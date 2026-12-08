import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FilterKind } from '../components/ReadingCard';
import {
  getDaysSinceUpdate, isCompletedAndFullyRead, isReleaseToday, isStalledReading,
  normalizeSearchText, normalizeText, parseChapterNum, parseTags,
} from '../helpers';
import type { Reading } from '../types';
export function useFilteredList(s: any) {
  const { readings, searchQuery, setSearchQuery, filterLetter, setFilterLetter, filterType, setFilterType, filterStatus, setFilterStatus, filterSiteStatus, setFilterSiteStatus, filterTag, setFilterTag, filterGenre, setFilterGenre, filterAuthor, setFilterAuthor, genreFilterSearch, setGenreFilterSearch, authorFilterSearch, setAuthorFilterSearch, filterFavorites, setFilterFavorites, filterToday, setFilterToday, filterStalled, setFilterStalled, showCompletedOnly, sortField, sortDirection, setScheduleVisible, flatListRef, showToast } = s;

  const completed100Count = useMemo(
    () => readings.filter((r: any) => isCompletedAndFullyRead(r)).length,
    [readings]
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
  }, []);

  const filteredReadings = useMemo(() => {
    const q = normalizeSearchText(searchQuery);

    const list = readings.filter((item: any) => {
      const completed100 = isCompletedAndFullyRead(item);
      if (showCompletedOnly ? !completed100 : completed100) return false;
      if (q) {
        const altTitlesText = (item.altTitles || []).map((a: any) => a.title).join(' ');
        const hay = normalizeSearchText(
          `${item.title} ${altTitlesText} ${item.author} ${item.publisher} ${item.genres} ${item.tags}`
        );
        if (!hay.includes(q)) return false;
      }
      if (filterLetter) {
        const normTitle = normalizeText(item.title);
        if (filterLetter === '#') {
          if (!/^[^a-z]/.test(normTitle)) return false;
        } else if (!normTitle.startsWith(filterLetter.toLowerCase())) {
          return false;
        }
      }
      if (filterType && item.type !== filterType) return false;
      if (filterStatus && item.status !== filterStatus) return false;
      if (filterSiteStatus && item.siteStatus !== filterSiteStatus) return false;
      if (filterTag && !parseTags(item.tags).includes(filterTag)) return false;
      if (filterGenre && !parseTags(item.genres).includes(filterGenre)) return false;
      if (
        filterAuthor &&
        (item.author || '').trim().toLowerCase() !== filterAuthor.trim().toLowerCase()
      ) {
        return false;
      }
      if (filterFavorites && !item.isFavorite) return false;
      if (filterToday && !isReleaseToday(item.releaseDay)) return false;
      if (filterStalled && !isStalledReading(item)) return false;
      return true;
    });

    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...list].sort((a: any, b: any) => {
      switch (sortField) {
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'chapter': {
          const ca = parseChapterNum(a.chapter);
          const cb = parseChapterNum(b.chapter);
          const va = Number.isFinite(ca) ? ca : -1;
          const vb = Number.isFinite(cb) ? cb : -1;
          return (va - vb) * dir;
        }
        case 'rating':
          return ((a.rating || 0) - (b.rating || 0)) * dir;
        case 'createdAt':
          return ((a.createdAt || 0) - (b.createdAt || 0)) * dir;
        case 'updatedAt':
        default:
          return ((a.updatedAt || 0) - (b.updatedAt || 0)) * dir;
      }
    });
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
    readings,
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

  return { availableTags, availableGenres, availableAuthors, filteredGenres, filteredAuthors, activeFilterCount, completed100Count, clearAllFilters, filteredReadings, handleFilterBy, handleJumpToRelated };
}
