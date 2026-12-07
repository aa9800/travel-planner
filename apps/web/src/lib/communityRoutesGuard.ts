export type CommunityRoutesRequestToken<TLang extends string> = {
  seq: number;
  lang: TLang;
  isCurrent: () => boolean;
};

/**
 * Tracks the latest community routes fetch sequence and active language so stale
 * responses from publish reloads or previous language loads never overwrite newer data.
 */
export function createCommunityRoutesGuard<TLang extends string>(
  getCurrentLang: () => TLang,
) {
  let latestSeq = 0;
  let active = true;

  return {
    begin(requestLang: TLang = getCurrentLang()): CommunityRoutesRequestToken<TLang> {
      latestSeq += 1;
      const seq = latestSeq;
      return {
        seq,
        lang: requestLang,
        isCurrent: () => active && seq === latestSeq && getCurrentLang() === requestLang,
      };
    },
    activate() {
      active = true;
    },
    invalidate() {
      latestSeq += 1;
    },
    dispose() {
      active = false;
      latestSeq += 1;
    },
  };
}
