import type { SiteRuleInput } from '../../helpers';
import type { LayoutPreset, Reading, ThemeColors } from '../../types';

export type FilterKind =
  | 'type'
  | 'status'
  | 'siteStatus'
  | 'publisher'
  | 'author'
  | 'tag'
  | 'genre'
  | 'today'
  | 'stalled'
  | 'schedule';

export interface ReadingCardProps {
  item: Reading;
  colors: ThemeColors;
  allReadings: Reading[];
  layoutPreset?: LayoutPreset;
  numCols?: number;
  isWide?: boolean;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onOpenUrl: (url: string) => void;
  onPlusOne?: (item: Reading) => void;
  onToggleFavorite: (item: Reading) => void;
  onOpenHistory: (item: Reading) => void;
  onEdit: (item: Reading) => void;
  onDelete: (item: Reading) => void;
  onFilterBy: (kind: FilterKind, value: string) => void;
  onJumpToRelated: (id: string) => void;
  coverRetryNonce?: number;
  onRecoverCover?: (item: Reading) => void;
  siteRules?: Record<string, SiteRuleInput> | null;
}

/**
 * Renders a reading entry card with cover, metadata pills, subtitle, chapter actions, and quick tools.
 */

export interface ReadingCardViewCtx {
  [key: string]: any;
}
