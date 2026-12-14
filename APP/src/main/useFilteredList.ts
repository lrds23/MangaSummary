import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FilterKind } from '../components/ReadingCard';
import {
  computeChaptersToRead, getDaysSinceUpdate, isCompletedAndFullyRead, isReleaseToday, isStalledReading,
  normalizeSearchText, normalizeText, parseChapterNum, parseTags,
} from '../helpers';
import type { Reading } from '../types';
export function useFilteredList(s: any) {
  const { readings, searchQuery, setSearchQuery, filterLetter, setFilterLetter, filterType, setFilterType, filterStatus, setFilterStatus, filterSiteStatus, setFilterSiteStatus, filterTag, setFilterTag, filterGenre, setFilterGenre, filterAuthor, setFilterAuthor, genreFilterSearch, setGenreFilterSearch, authorFilterSearch, setAuthorFilterSearch, filterFavorites, setFilterFavorites, filterToday, setFilterToday, filterStalled, setFilterStalled, onlyUnreadChapters, setOnlyUnreadChapters, showCompletedOnly, sortField, sortDirection, setScheduleVisible, flatListRef, showToast } = s;

  const indexedReadings = useMemo(
    () =>
      readings.map((item: any) => {
        const altTitlesText = (item.altTitles || []).map((a: any) => a.title).join(' ');
        return {
          item,
          completed100: isCompletedAndFullyRead(item),
          searchHay: normalizeSearchText(
            `${item.title} ${altTitlesText} ${item.author} ${item.publisher} ${item.genres} ${item.tags}`
          ),
          normTitle: normalizeText(item.title),
          tagsList: parseTags(item.tags),
          genresList: parseTags(item.genres),
          normAuthor: (item.author || '').trim().toLowerCase(),
          chapterNum: parseChapterNum(item.chapter),
          totalChaptersNum: parseChapterNum(item.latestChapter),
          chaptersToRead: computeChaptersToRead(item),
        };
      }),
    [readings]
  );

  const completed100Count = useMemo(
    () => indexedReadings.filter((entry: any) => entry.completed100).length,
    [indexedReadings]
  );

  const newChaptersCount = useMemo(
    () => indexedReadings.filter((entry: any) => entry.chaptersToRead > 0).length,
    [indexedReadings]
  );

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    readings.forEach((r: any) => parseTags(r.tags).forEach((t: any) => set.add(t)));
    return Array.from(set).sort((a: any, b: any) => a.localeCompare(b));
  }, [readings]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    readings.forEach((r: any) => parseTags(r.genres).forEach((g) => set.add(g)));
    return Array.from(set).sort((a: any, b: any) => a.localeCompare(b));
  }, [readings]);

  const availableAuthors = useMemo(() => {
    const map = new Map<string, string>();
    readings.forEach((r: any) => {
      const a = (r.author || '').trim();
      if (!a) return;
      const key = a.toLowerCase();
      if (!map.has(key)) map.set(key, a);
    });
    return Array.from(map.values()).sort((a: any, b: any) => a.localeCompare(b));
  }, [readings]);

  const filteredGenres = useMemo(() => {
    const q = normalizeText(genreFilterSearch);
    if (!q) return availableGenres;
    return availableGenres.filter((g) => normalizeText(g).includes(q));
  }, [availableGenres, genreFilterSearch]);

  const filteredAuthors = useMemo(() => {
    const q = normalizeText(authorFilterSearch);
    if (!q) return availableAuthors;
    return availableAuthors.filter((a: any) => normalizeText(a).includes(q));
  }, [availableAuthors, authorFilterSearch]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterLetter) count++;
    if (filterType) count++;
    if (filterStatus) count++;
    if (filterSiteStatus) count++;
    if (filterTag) count++;
    if (filterGenre) count++;
    if (filterAuthor) count++;
    if (filterFavorites) count++;
    if (filterToday) count++;
    if (filterStalled) count++;
    if (onlyUnreadChapters) count++;
    return count;
  }, [
    filterAuthor,
    filterFavorites,
    filterGenre,
    filterLetter,
    filterSiteStatus,
    filterStalled,
    filterStatus,
    filterTag,
    filterToday,
    filterType,
    onlyUnreadChapters,
  ]);

  const clearAllFilters = useCallback(() => {
    setFilterLetter('');
    setFilterType('');
    setFilterStatus('');
    setFilterSiteStatus('');
    setFilterTag('');
    setFilterGenre('');
    setFilterAuthor('');
    setGenreFilterSearch('');
    setAuthorFilterSearch('');
    setFilterFavorites(false);
    setFilterToday(false);
    setFilterStalled(false);
    setOnlyUnreadChapters(false);
  }, []);

  const filteredReadings = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    const normFilterLetter = filterLetter ? filterLetter.toLowerCase() : '';
    const normFilterAuthor = filterAuthor ? filterAuthor.trim().toLowerCase() : '';

    const list = indexedReadings.filter((entry: any) => {
      const { item, completed100, searchHay, normTitle, tagsList, genresList, normAuthor } = entry;
      if (showCompletedOnly ? !completed100 : completed100) return false;
      if (q && !searchHay.includes(q)) return false;
      if (filterLetter) {
        if (filterLetter === '#') {
          if (!/^[^a-z]/.test(normTitle)) return false;
        } else if (!normTitle.startsWith(normFilterLetter)) {
          return false;
        }
      }
      if (filterType && item.type !== filterType) return false;
      if (filterStatus && item.status !== filterStatus) return false;
      if (filterSiteStatus && item.siteStatus !== filterSiteStatus) return false;
      if (filterTag && !tagsList.includes(filterTag)) return false;
      if (filterGenre && !genresList.includes(filterGenre)) return false;
      if (normFilterAuthor && normAuthor !== normFilterAuthor) return false;
      if (filterFavorites && !item.isFavorite) return false;
      if (filterToday && !isReleaseToday(item.releaseDay)) return false;
      if (filterStalled && !isStalledReading(item)) return false;
      if (onlyUnreadChapters && entry.chaptersToRead <= 0) return false;
      return true;
    });

    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...list]
      .sort((a: any, b: any) => {
        const ra = a.item;
        const rb = b.item;
        switch (sortField) {
          case 'title':
            return ra.title.localeCompare(rb.title) * dir;
          case 'chapter': {
            const va = Number.isFinite(a.chapterNum) ? a.chapterNum : -1;
            const vb = Number.isFinite(b.chapterNum) ? b.chapterNum : -1;
            return (va - vb) * dir;
          }
          case 'totalChapters': {
            const va = Number.isFinite(a.totalChaptersNum) && a.totalChaptersNum > 0 ? a.totalChaptersNum : 0;
            const vb = Number.isFinite(b.totalChaptersNum) && b.totalChaptersNum > 0 ? b.totalChaptersNum : 0;
            return (va - vb) * dir;
          }
          case 'readChapters': {
            const va = Number.isFinite(a.chapterNum) && a.chapterNum > 0 ? a.chapterNum : 0;
            const vb = Number.isFinite(b.chapterNum) && b.chapterNum > 0 ? b.chapterNum : 0;
            return (va - vb) * dir;
          }
          case 'chaptersToRead':
            return (a.chaptersToRead - b.chaptersToRead) * dir;
          case 'rating':
            return ((ra.rating || 0) - (rb.rating || 0)) * dir;
          case 'createdAt':
            return ((ra.createdAt || 0) - (rb.createdAt || 0)) * dir;
          case 'updatedAt':
          default:
            return ((ra.updatedAt || 0) - (rb.updatedAt || 0)) * dir;
        }
      })
      .map((entry: any) => entry.item);
  }, [
    filterAuthor,
    filterFavorites,
    filterGenre,
    filterLetter,
    filterSiteStatus,
    filterStalled,
    filterStatus,
    filterTag,
    filterToday,
    filterType,
    indexedReadings,
    onlyUnreadChapters,
    searchQuery,
    showCompletedOnly,
    sortDirection,
    sortField,
  ]);

  const handleFilterBy = useCallback((kind: FilterKind, value: string) => {
    switch (kind) {
      case 'type':
        setFilterType((prev: any) => (prev === value ? '' : value));
        break;
      case 'status':
        setFilterStatus((prev: any) => (prev === value ? '' : value));
        break;
      case 'siteStatus':
        setFilterSiteStatus((prev: any) => (prev === value ? '' : value));
        break;
      case 'tag':
        setFilterTag((prev: any) => (prev === value ? '' : value));
        break;
      case 'genre':
        setFilterGenre((prev: any) => (prev === value ? '' : value));
        break;
      case 'author':
        setFilterAuthor((prev: any) =>
          prev.trim().toLowerCase() === value.trim().toLowerCase() ? '' : value
        );
        break;
      case 'publisher':
        setSearchQuery(value);
        break;
      case 'today':
        setFilterToday((prev: any) => !prev);
        break;
      case 'stalled':
        setFilterStalled((prev: any) => !prev);
        break;
      case 'schedule':
        setScheduleVisible(true);
        break;
    }
  }, []);

  const handleJumpToRelated = useCallback(
    (id: string) => {
      const idx = filteredReadings.findIndex((r: any) => r.id === id);
      if (idx >= 0) {
        flatListRef.current?.scrollToIndex({ index: idx, animated: true });
        return;
      }
      const target = readings.find((r: any) => r.id === id);
      if (target) {
        clearAllFilters();
        setSearchQuery(target.title);
      } else {
        showToast('Obra relacionada não encontrada.', 'info');
      }
    },
    [clearAllFilters, filteredReadings, readings, showToast]
  );

  // Bulk selection handlers

  return { availableTags, availableGenres, availableAuthors, filteredGenres, filteredAuthors, activeFilterCount, completed100Count, newChaptersCount, clearAllFilters, filteredReadings, handleFilterBy, handleJumpToRelated };
}
