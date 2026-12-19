# Run inside the single-site Discourse container with Rails runner. The default
# invocation is a read-only preflight. Never print rows, SQL or exception details.
# See COMMUNITY.md for the reviewed upstream schema and retention limits.
module ForumPrivacy
  BATCH = 250
  # Each entry specifies an IP column, its nullable PostgreSQL type as exposed
  # by Active Record, and the time of collection or last relevant activity.
  FIELDS = {
    "users" => [
      ["registration_ip_address", :inet, "created_at"],
      ["ip_address", :inet, "COALESCE(last_seen_at, created_at)"]
    ],
    "user_auth_tokens" => [["client_ip", :inet, "rotated_at"]],
    "user_auth_token_logs" => [["client_ip", :inet, "created_at"]],
    "user_histories" => [["ip_address", :string, "created_at"]],
    "topic_link_clicks" => [["ip_address", :inet, "created_at"]]
  }.freeze

  def self.plan
    raise unless SiteSetting.keep_old_ip_address_count == 0
    raise unless SiteSetting.enable_backups && SiteSetting.backup_frequency == 1 && SiteSetting.maximum_backups == 7

    # These are separate, non-null, unique address records. Do not remove
    # history or alter a constraint to make this job pass on an existing site.
    db = ActiveRecord::Base.connection
    raise unless db.adapter_name == "PostgreSQL"
    raise if db.select_value("SELECT 1 FROM user_ip_address_histories LIMIT 1")

    FIELDS.flat_map do |table, fields|
      model = Class.new(ActiveRecord::Base) { self.table_name = table }
      columns = model.columns_hash
      raise unless model.primary_key == "id" && columns.fetch("id").type == :integer
      raise if model.locking_enabled? # never update a lock counter with the address
      known = fields.map(&:first)
      columns.each do |name, column|
        if [:inet, :cidr].include?(column.type) || name.match?(/(?:\A|_)ip(?:_address)?\z/)
          raise unless known.include?(name)
        end
      end
      fields.map do |name, type, clock|
        field = columns.fetch(name)
        raise unless field.type == type && field.null
        clock.scan(/[a-z_]+/).each { |key| raise unless columns.fetch(key).type == :datetime }
        rows = model.where.not(name => nil)
        # Discourse allows a missing timestamp in the token log. Never guess.
        raise if rows.where("#{clock} IS NULL").exists?
        [rows, name, clock]
      end
    end
  end

  def self.run
    tasks = plan # validate every target before the first update
    return unless ENV["FORUM_IP_CLEANUP"] == "apply"

    cutoff = Time.now.utc - 86_400
    tasks.each do |rows, name, clock|
      eligible = rows.where("#{clock} < ?", cutoff)
      last = nil
      loop do
        page = last ? eligible.where("id > ?", last) : eligible
        ids = page.order(:id).limit(BATCH).pluck(:id)
        break if ids.empty?
        # Recheck the time predicate at write time. A concurrent visit or
        # token rotation can make a selected row too recent to change.
        eligible.where(id: ids).update_all(name => nil)
        last = ids.last
      end
    end
  end
end

begin
  ForumPrivacy.run
rescue StandardError
  abort "Forum privacy check failed. Review settings, schema and history in private."
end
