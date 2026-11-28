// BoxLog: the on-chain mirror of one box's CubeLog. Owner: Chris.
// One PDA per box, seeds = ["box", box_hash]. Append-only: entries are packed into `data` as
//   position (u16 LE) | length (u8) | moves (ASCII, e.g. "R U2 F'")
// and each append also logs "#<n> cube <position>: <moves>" so the explorer shows readable moves.
// The server builds instructions by hand (Anchor's default discriminators + Borsh), so keep
// instruction names, argument order and account layout in step with app/api/sync.
use anchor_lang::prelude::*;

// The deployed program on devnet (Solana Playground sets this on `build`; keep the repo in step).
declare_id!("2fcTBQbRMurzeYLBgB7yLk4YFLLzNSLUsabrpWGoyuzo");

#[program]
pub mod box_log {
    use super::*;

    pub fn init_box(ctx: Context<InitBox>, box_hash: [u8; 32]) -> Result<()> {
        let log = &mut ctx.accounts.box_log;
        log.authority = ctx.accounts.payer.key();
        log.box_hash = box_hash;
        log.count = 0;
        log.data = Vec::new();
        Ok(())
    }

    /// `expected_count` must equal the entries already stored, so a retried batch can't be appended twice.
    pub fn append(ctx: Context<Append>, _box_hash: [u8; 32], expected_count: u32, entries: Vec<EntryIn>) -> Result<()> {
        let log = &mut ctx.accounts.box_log;
        require!(log.count == expected_count, BoxLogError::WrongCount);
        require!(!entries.is_empty(), BoxLogError::Empty);
        for e in entries.iter() {
            require!(e.moves.len() <= u8::MAX as usize, BoxLogError::TooLong);
            require!(e.moves.bytes().all(|c| b"UDFRLB2' ".contains(&c)), BoxLogError::BadMoves);
            log.data.extend_from_slice(&e.position.to_le_bytes());
            log.data.push(e.moves.len() as u8);
            log.data.extend_from_slice(e.moves.as_bytes());
            msg!("#{} cube {}: {}", log.count, e.position, e.moves);
            log.count += 1;
        }
        Ok(())
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct EntryIn {
    pub position: u16,
    pub moves: String,
}

#[account]
pub struct BoxLog {
    pub authority: Pubkey,
    pub box_hash: [u8; 32],
    pub count: u32,
    pub data: Vec<u8>,
}

impl BoxLog {
    /// Discriminator + authority + box_hash + count + empty Vec prefix.
    pub const BASE: usize = 8 + 32 + 32 + 4 + 4;
}

fn added_bytes(entries: &[EntryIn]) -> usize {
    entries.iter().map(|e| 3 + e.moves.len()).sum()
}

#[derive(Accounts)]
#[instruction(box_hash: [u8; 32])]
pub struct InitBox<'info> {
    #[account(init, payer = payer, space = BoxLog::BASE, seeds = [b"box", box_hash.as_ref()], bump)]
    pub box_log: Account<'info, BoxLog>,
    #[account(mut)]
    pub payer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(box_hash: [u8; 32], expected_count: u32, entries: Vec<EntryIn>)]
pub struct Append<'info> {
    #[account(
        mut,
        seeds = [b"box", box_hash.as_ref()],
        bump,
        has_one = authority @ BoxLogError::NotAuthority,
        realloc = box_log.to_account_info().data_len() + added_bytes(&entries),
        realloc::payer = authority,
        realloc::zero = false,
    )]
    pub box_log: Account<'info, BoxLog>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[error_code]
pub enum BoxLogError {
    #[msg("expected_count doesn't match the entries already stored")]
    WrongCount,
    #[msg("Nothing to append")]
    Empty,
    #[msg("Moves longer than 255 characters")]
    TooLong,
    #[msg("Moves may only contain U D F R L B 2 ' and spaces")]
    BadMoves,
    #[msg("Only the box's authority can append")]
    NotAuthority,
}
