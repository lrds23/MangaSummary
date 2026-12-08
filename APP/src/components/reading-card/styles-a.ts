export const readingCardStylesA = {
  card: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    gap: 12,
  },
  cardSelected: {
    borderWidth: 2,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxMark: {
    fontSize: 13,
    fontWeight: '700',
  },
  coverBox: {
    width: 64,
    height: 92,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  coverImage: {
    width: 64,
    height: 92,
  },
  coverLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverFallback: {
    fontSize: 24,
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  subtitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  authorLink: {
    textDecorationLine: 'underline',
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: 180,
  },
  pillGenre: {
    borderStyle: 'dashed',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  actionRow: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  chapterCol: {
    alignItems: 'flex-start',
    gap: 6,
    flexShrink: 1,
  },
  chapterInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chapterLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  plusOneBtn: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  plusOneText: {
    fontSize: 12,
    fontWeight: '700',
  },
  newChapterBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  newChapterText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  iconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: {
    fontSize: 15,
  },

  // Compact preset
  compactCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
    marginBottom: 8,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactCoverBox: {
    width: 40,
    height: 56,
    borderRadius: 6,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  compactCoverImage: {
    width: 40,
    height: 56,
  },
  compactCoverFallback: {
    fontSize: 18,
  },
  compactInfoCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  compactTitle: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
} as const;
