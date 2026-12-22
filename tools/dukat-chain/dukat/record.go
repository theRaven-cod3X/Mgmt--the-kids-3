package dukat

import "context"

// Record replays a finished world and keeps it, exactly as MsgRecordWorld does. ../mining uses it to make a world an NFT.
func (k Keeper) Record(ctx context.Context, sender, world string) error {
	_, err := server{k}.RecordWorld(ctx, &MsgRecordWorld{Sender: sender, World: world})
	return err
}
