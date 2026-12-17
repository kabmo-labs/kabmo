# SSH FS

Mount a remote server over SSH and work with its files inside Kabmo: browse a
remote tree, open and save text files, upload and download (a folder downloads
as a ZIP), and open an SSH terminal — all over SFTP, with no extra service on
the remote host beyond the OpenSSH default.

Agents can use the same mounts: the plugin registers an MCP server with tools for
listing, reading, writing, creating and deleting remote paths, and any file can
be sent to the composer as an "Ask agent" prompt.

## Setup

1. Open **SSH FS** in the activity bar and press **+**.
2. Fill in the host, the SSH user, and optionally a port, a remote root (the
   mount never leaves that directory; `~/path` resolves on the host), a
   private-key path and a password.
3. **Test** verifies authentication, the SFTP channel and the root resolution,
   then closes the probe connection.
4. **Connect** opens the mount. One SSH connection per mount is shared by the
   browser, the editor and the terminal, and it closes after 60 seconds idle.

Auth order: `keyPath` (with an optional passphrase) → password → `ssh-agent`
(`$SSH_AUTH_SOCK`). Passwords live in the plugin's own data directory
(`~/.kabmo/sshfs/`), are never returned to the browser — the form only learns
whether one is stored.

The first connection to a host records its key fingerprint and every later
connection is checked against it (trust on first use). Delete
`~/.kabmo/sshfs/hostKeys.json` to forget the recorded keys.

## Working with a mount

- **Sessions are remembered**: a mount you reconnect to within ten minutes
  opens where you left it. A dropped transport is retried once, and both the
  loss and the recovery announce themselves.
- The **address bar** is a path field: type `src/app`, `/src/app` or `/`, press
  Enter, and Escape restores the current folder. Every path stays inside the
  mount root.
- The **chevron** expands a folder in place; the row itself opens it. Connected
  mounts are tabs above the working area, and the mounts rail can be hidden,
  resized (drag the divider, arrow keys, double-click to reset) and its groups
  remember whether they were collapsed.
- **New file**, **New folder**, rename and delete live in the folder's
  right-click menu; each row has its own actions, including **Copy relative
  path** and **Download** (a folder arrives as a ZIP archive, after a
  confirmation).
- **Uploads** run in a queue at the bottom: per-file progress, cancel one,
  cancel all, clear finished. Chunks are 512 KiB, so large files are not
  buffered in memory.
- **Edits are drafts**: switching tabs, hiding the panel or reloading keeps an
  unsaved file, and reopening one that differs from the server asks
  **Keep / Discard / Cancel**. Syntax highlighting follows the file name.

## Limits

- Text reads are capped at 4 MiB and text writes at 2 MiB; larger files go
  through the streaming transfer routes instead.
- Every path is relative to the mount root; `..`, `\` and NUL bytes are refused
  before a connection is attempted.
- A folder download is limited to 65,535 entries and 4 GiB per file (ZIP's
  non-ZIP64 ceiling).

## Agent tools

The MCP server exposes `sshfs_list`, `sshfs_ls`, `sshfs_read`, `sshfs_write`,
`sshfs_mkdir`, `sshfs_delete` and `sshfs_rename`. A refusal is a result the agent
can read (for example "no mount named prod"), not a transport error.

Kabmo delivers this server automatically as `sshfs:files` to every chat it
starts: omp receives it in the session's `mcp.json`, and ACP harnesses receive it
on `session/new`. No manual registration is needed inside Kabmo. The **MCP**
button in the mounts rail lists the tools and copies a ready-made config for a
standalone omp CLI or another harness.

## Export and import

**Export** writes every mount and its saved password or passphrase to
`sshfs-connections.json` — the warning before the download is the point: the
file is plaintext credentials. **Import** merges a file like that back, by name
(same name replaces). Both are per install, not synced anywhere.

## Not implemented

PuTTY sessions, jump hosts/proxies, SFTP-sudo and remote shell task runners are
out of scope; keep the mount root and the auth simple. `tmux` sessions from the
original vscode-sshfs workflow are not part of this plugin — Kabmo's own
terminal panel is where local tmux lives.
