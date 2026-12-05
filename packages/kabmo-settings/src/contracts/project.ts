export interface ProjectConfigItem {
  id: string;
  folderId?: number;
  name: string;
  path: string;
  model: string;
  accentColor: string;
  icon: string;
  customIconUrl?: string;
  isPinned?: boolean;
  isExpanded?: boolean;
  /** The account that owns this workspace row. */
  ownerAccountId?: string;
  ownerName?: string;
  /** True when the signed-in account is not the owner. */
  isShared?: boolean;
  /** True when the signed-in account may rename, rebind, share or delete it. */
  canManage?: boolean;
  /** Accounts this workspace is shared with. Owner-side only. */
  shares?: Array<{ accountId: string; name: string }>;
}

export interface AccentColorOption {
  label: string;
  value: string;
  bgHex: string;
}
