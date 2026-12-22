# Four things that make the server safer

These are ready to run. Nothing here has been run on the live server. Do them one at a time, in any order, in the server's terminal (Hostinger: VPS, then **Terminal**). The sites stay online.

First look. This changes nothing:

```sh
cd /root/game-setup
bash deploy/server-keys.sh check
```

It tells you whether passwords still work, how many login keys of yours it found, and which key approves releases.

## 1. Log in with a key, never with a password

Robots try passwords on every server all day. Nobody can guess a key.

1. On your computer, make a key and give it to Hostinger, as in [the server guide, Part 5](HOSTINGER.md#log-in-with-a-key-not-a-password), points 1 to 4. Stop there: point 5 is replaced by this page.
2. On the server:

   ```sh
   bash deploy/server-keys.sh keys-only
   ```

3. **Leave that window open.** Open a second one on your computer and log in with `ssh root@YOUR_SERVER_IP`.
4. It worked: `bash deploy/server-keys.sh keep`. It did not: wait. Passwords come back by themselves after ten minutes.

If you have no key on the server yet, the script says so and changes nothing. To allow passwords again later, use `undo`. The Terminal button in Hostinger's dashboard is the last way in.

## 2. Your own key approves releases

When the server was set up, it made a stand-in for the DAO's approver key. That was fine while no vote decides a release. It has to go before votes count, because its private half lies on the server it is supposed to guard.

1. On your computer, make a new key. Give it a passphrase and never copy the file without `.pub` anywhere:

   ```sh
   ssh-keygen -t ed25519 -C dao-approval -f ~/.ssh/dao_approver
   cat ~/.ssh/dao_approver.pub
   ```

2. On the server, paste the line that `cat` showed between the quotes:

   ```sh
   bash deploy/server-keys.sh approver "ssh-ed25519 AAAA..."
   ```

3. Compare the number it prints with `ssh-keygen -lf ~/.ssh/dao_approver.pub` on your computer.

The script refuses a private key, the key you log in with and the key that signs the code. It deletes the stand-in only after the release tool has accepted the new key. It does not switch votes on: [that is a separate decision](DAO-DESK.md).

## 3. A copy of the backups outside the server

Every night the server copies the games, the sign-ins and the wiki, and the forum copies itself. All of it lies on the same server, so all of it is lost with the server.

**Without any new account.** Run this on your own computer (Linux, or Windows with WSL) once a week. It asks for a passphrase and saves one locked file:

```sh
bash deploy/fetch-backup.sh root@YOUR_SERVER_IP
```

It brings the games and the back office. The forum and the wiki are not in it.

**By itself, every night.** This needs a storage place that speaks SFTP, at another company than the server's. Which one, and paying for it, is your choice.

1. On your computer, make a key pair that locks and opens the copies, and save the public half:

   ```sh
   gpg --quick-gen-key pip-backup future-default default never
   gpg --armor --export pip-backup > backup-key.asc
   ```

   Keep a copy of the private half (`gpg --armor --export-secret-keys pip-backup`) in your password manager. **Without it nobody can open a copy, you included.** It must never be on the server.

2. Put `backup-key.asc` on the server, then:

   ```sh
   bash deploy/offsite-backup.sh setup backup-key.asc sftp://NAME@HOST/game-backups
   ```

   It prints the server's upload key, which you give to the storage, and the storage's own key, which you compare with what the provider publishes. Nothing is sent yet.

3. Run the same line again with the storage's key in front: `HOST_KEY=SHA256:... bash deploy/offsite-backup.sh setup ...`. It sends the first copy and then one every night.

`offsite-backup status` shows the last one, `offsite-backup now` sends one, `offsite-backup off` stops it. If a backup has stopped or the storage does not answer, the night's run fails and `journalctl -u game-offsite -n 20` says why. [Section 4](#4-a-warning-when-a-backup-fails) tells you by mail.

**Once, open a copy.** A backup nobody has opened is a hope. On your computer: `gpg -d game-DAY.tar.gpg | tar -t` lists what is in it.

Good to know:

- Copies older than 13 days are deleted at every run, because what a player erased must be gone everywhere after two weeks. If you stop the nightly run, or lose the server, delete the old copies at the storage yourself.
- The server can delete copies at the storage, so an intruder on the server could too. If your storage can keep its own snapshots, let it keep them for at most a week.
- `/etc/game/game.env` is not in any copy. It holds the server's secrets, and an old database is worth little without it: [save it separately](HOSTINGER.md#save-the-secrets-file-this-matters-more-than-it-looks).
- The storage company now holds locked personal data. The privacy notice has to name it before you start.

## 4. A warning when a backup fails

A backup that stopped weeks ago looks the same as one that works, until you need it. This looks every morning at the games, the back office, the wiki, the forum and the copy outside the server. Each must be there, less than a day and a half old and a whole file.

**Shown when you log in.** Without any account:

```sh
bash deploy/backup-watch.sh setup
```

When something is wrong, the next login starts with **BACKUP PROBLEM** and says which backup and why. When all is well it says nothing.

**By mail as well.** For this the server opens a private address at a check-in service every morning. If the address is not opened in time, the service mails you. So you also hear about it when the whole server is down. [Healthchecks.io](https://healthchecks.io/) is one; its free plan is enough, and you can also run the same program yourself.

1. Make an account there and one check: period **1 day**, grace time **2 hours**. Leave the mail notice on.
2. Copy the check's ping address and run:

   ```sh
   bash deploy/backup-watch.sh setup https://THE-PING-ADDRESS
   ```

The server sends no name, no file and no reason. The service sees the server's address, the time, and whether all is well. Keep the ping address to yourself: anyone who has it could say that all is well.

`backup-watch status` shows the last check, `backup-watch now` checks, `backup-watch off` stops it. Pause the check at the service too, or it will mail you.
