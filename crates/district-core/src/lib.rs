//! The Discord side of District.
//!
//! The app reads one server through a bot the user owns: who is in it, their
//! status, and new messages. Everything here only reads; the bot never sends
//! anything. The pieces are kept small and pure where they can be, so most of
//! the logic is tested without a network:
//!
//! - [`model`]: what the house is told, in the same shape as the TypeScript side.
//! - [`content`]: turns raw message text into something a speech bubble can show.
//! - [`state`]: keeps the server's members, names and channels up to date.
//! - [`config`]: the saved token and choices, readable only by the user.
//! - [`gateway`]: the live connection.

pub mod config;
pub mod content;
pub mod gateway;
pub mod model;
pub mod state;
