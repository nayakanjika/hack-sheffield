// BoxLog: the on-chain mirror of one box's CubeLog. Owner: Chris.
// One PDA per box, seeds = ["box", box_hash]. Append-only: entries are packed into `data` as
//   position (u16 LE) | length (u8) | moves (ASCII, e.g. "R U2 F'")
// and each append also logs "#<n> cube <position>: <moves>" so the explorer shows readable moves.
// The server builds instructions by hand (Anchor's default discriminators + Borsh), so keep
// instruction names, argument order and account layout in step with app/api/sync.
//
// `append` reads and writes the account as raw bytes. Deserialising it as Account<BoxLog> copied
// the whole log onto the 32 KB program heap (and `extend` doubled that copy), so boxes stopped
// growing at about 150 entries with "memory allocation failed, out of memory".
use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};
use anchor_lang::Discriminator;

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
        require!(!entries.is_empty(), BoxLogError::Empty);
        for e in entries.iter() {
            require!(e.moves.len() <= u8::MAX as usize, BoxLogError::TooLong);
            require!(e.moves.bytes().all(|c| b"UDFRLB2' ".contains(&c)), BoxLogError::BadMoves);
        }

        let info = ctx.accounts.box_log.to_account_info();
        let (mut count, len) = {
            let data = info.try_borrow_data()?;
            require!(data.len() >= BoxLog::BASE, BoxLogError::NotABox);
            require!(data[..8] == BoxLog::DISCRIMINATOR[..], BoxLogError::NotABox);
            require!(data[8..40] == ctx.accounts.authority.key().to_bytes()[..], BoxLogError::NotAuthority);
            (read_u32(&data, COUNT_AT), read_u32(&data, LEN_AT) as usize)
        };
        require!(count == expected_count, BoxLogError::WrongCount);

        // Grow the account, topping up rent from the authority.
        let old_size = info.data_len();
        let new_size = old_size + added_bytes(&entries);
        let needed = Rent::get()?.minimum_balance(new_size);
        if info.lamports() < needed {
            let accounts = Transfer { from: ctx.accounts.authority.to_account_info(), to: info.clone() };
            transfer(CpiContext::new(ctx.accounts.system_program.to_account_info(), accounts), needed - info.lamports())?;
        }
        info.realloc(new_size, false)?;

        let mut data = info.try_borrow_mut_data()?;
        let mut at = BoxLog::BASE + len;
        for e in entries.iter() {
            let moves = e.moves.as_bytes();
            data[at..at + 2].copy_from_slice(&e.position.to_le_bytes());
            data[at + 2] = moves.len() as u8;
            data[at + 3..at + 3 + moves.len()].copy_from_slice(moves);
            at += 3 + moves.len();
            msg!("#{} cube {}: {}", count, e.position, e.moves);
            count += 1;
        }
        data[COUNT_AT..COUNT_AT + 4].copy_from_slice(&count.to_le_bytes());
        data[LEN_AT..LEN_AT + 4].copy_from_slice(&((at - BoxLog::BASE) as u32).to_le_bytes());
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

/// Byte offsets of `count` and of the `data` Vec's length prefix in the account.
const COUNT_AT: usize = 8 + 32 + 32;
const LEN_AT: usize = COUNT_AT + 4;

fn read_u32(data: &[u8], at: usize) -> u32 {
    u32::from_le_bytes([data[at], data[at + 1], data[at + 2], data[at + 3]])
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
#[instruction(box_hash: [u8; 32])]
pub struct Append<'info> {
    /// CHECK: a BoxLog read and written as raw bytes (see `append`): the address comes from the
    /// seeds, the owner is this program, and `append` checks the discriminator and authority.
    #[account(mut, seeds = [b"box", box_hash.as_ref()], bump, owner = crate::ID)]
    pub box_log: UncheckedAccount<'info>,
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
    #[msg("Not a BoxLog account")]
    NotABox,
}
