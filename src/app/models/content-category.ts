export const CONTENT_CATEGORIES = [
  { value: 'FREE', label: 'मोफत चाचणी', englishLabel: 'Free', icon: 'ph-gift' },
  { value: 'FOREST_BHARTI', label: 'वनरक्षक भरती', englishLabel: 'Forest', icon: 'ph-tree-evergreen' },
  { value: 'POLICE_BHARTI', label: 'पोलीस भरती', englishLabel: 'Police', icon: 'ph-shield-star' },
] as const;

export type ContentCategory = typeof CONTENT_CATEGORIES[number]['value'];

export function resolveContentCategory(value: string | null): ContentCategory {
  return CONTENT_CATEGORIES.find(option => option.value === value)?.value ?? 'FREE';
}
