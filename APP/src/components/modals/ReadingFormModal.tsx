import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SITE_STATUSES } from '../../config';
import {
  formatReleaseSchedule,
  incrementChapterString,
  mergeAltTitles,
  mergeRelations,
  normalizeAltTitles,
  normalizeCoverUrl,
  normalizeRelations,
  normalizeSearchText,
  normalizeText,
  parseChapterNum,
  parseReleaseSchedule,
} from '../../helpers';
import type { AltTitle, RelationEntry } from '../../types';
import { AppIcon } from '../AppIcon';
import { CoverRecoveryModal } from './CoverRecoveryModal';
import { ModalShell } from './ModalShell';
import { renderFormFieldsSection } from './ReadingFormFields';
import { renderFormRelations, renderFormStickyFooter } from './ReadingFormRelations';
import { renderFormTopAndTitleSection } from './ReadingFormSections';
import { isPcProxyEnv, runReadingFormMetadataFetch, type ReadingFormData, type ReadingFormModalProps } from './ReadingFormTypes';
import { styles } from './styles';

export type { ReadingFormData, ReadingFormValues, ReadingFormModalProps } from './ReadingFormTypes';

export function ReadingFormModal({
  visible,
  onClose,
  onSave,
  editing,
  allReadings,
  colors,
  isWide = false,
}: ReadingFormModalProps) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [altTitles, setAltTitles] = useState<AltTitle[]>([]);
  const [newAltTitle, setNewAltTitle] = useState('');
  const [titleDropdownOpen, setTitleDropdownOpen] = useState(false);
  const [titleOpenSnapshot, setTitleOpenSnapshot] = useState('');
  const [relations, setRelations] = useState<RelationEntry[]>([]);
  const [newRelType, setNewRelType] = useState<'sequel' | 'prequel'>('sequel');
  const [newRelTitle, setNewRelTitle] = useState('');
  const [newRelUrl, setNewRelUrl] = useState('');
  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [chapter, setChapter] = useState('0');
  const [latestChapter, setLatestChapter] = useState('');
  const [type, setType] = useState<string>('Mangá');
  const [typeTouched, setTypeTouched] = useState(false);
  const [status, setStatus] = useState<string>('Lendo');
  const [siteStatus, setSiteStatus] = useState<string>('');
  const [url, setUrl] = useState('');
  const [publisher, setPublisher] = useState('');
  const [author, setAuthor] = useState('');
  const [genres, setGenres] = useState('');
  const [tags, setTags] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [coverPreviewNonce, setCoverPreviewNonce] = useState(0);
  const [isRefreshingCover, setIsRefreshingCover] = useState(false);
  const [releaseDay, setReleaseDay] = useState('');
  const [rating, setRating] = useState(0);
  const [siteRating, setSiteRating] = useState('');
  const [notes, setNotes] = useState('');
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [relatedQuery, setRelatedQuery] = useState('');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [marinateDays, setMarinateDays] = useState('0');
  const [marinateUntil, setMarinateUntil] = useState(0);
  const [marinateMinChapters, setMarinateMinChapters] = useState('0');
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [metaMessage, setMetaMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    if (editing) {
      setTitle(editing.title || '');
      setAltTitles(normalizeAltTitles(editing.altTitles));
      setRelations(normalizeRelations(editing.relations));
      setChapter(String(editing.chapter ?? '0'));
      setLatestChapter(editing.latestChapter || '');
      setType(editing.type || 'Mangá');
      setTypeTouched(Boolean(editing.type));
      setStatus(editing.status || 'Lendo');
      setSiteStatus(editing.siteStatus || '');
      setUrl(editing.url || '');
      setPublisher(editing.publisher || '');
      setAuthor(editing.author || '');
      setGenres(editing.genres || '');
      setTags(editing.tags || '');
      setCoverUrl(editing.coverUrl || '');
      setReleaseDay(editing.releaseDay ?? '');
      setRating(Number(editing.rating) || 0);
      setSiteRating(editing.siteRating > 0 ? String(editing.siteRating) : '');
      setNotes(editing.notes || '');
      setRelatedIds(Array.isArray(editing.relatedIds) ? editing.relatedIds : []);
      setNotificationsEnabled(editing.notificationsEnabled !== false);
      setMarinateDays(String(Math.max(0, Math.floor(Number(editing.marinateDays) || 0))));
      setMarinateUntil(Math.max(0, Number(editing.marinateUntil) || 0));
      setMarinateMinChapters(String(Math.max(0, Math.floor(Number(editing.marinateMinChapters) || 0))));
    } else {
      setTitle('');
      setAltTitles([]);
      setRelations([]);
      setChapter('0');
      setLatestChapter('');
      setType('Mangá');
      setTypeTouched(false);
      setStatus('Lendo');
      setSiteStatus('');
      setUrl('');
      setPublisher('');
      setAuthor('');
      setGenres('');
      setTags('');
      setCoverUrl('');
      setReleaseDay('');
      setRating(0);
      setSiteRating('');
      setNotes('');
      setRelatedIds([]);
      setNotificationsEnabled(true);
      setMarinateDays('0');
      setMarinateUntil(0);
      setMarinateMinChapters('0');
    }
    setNewAltTitle('');
    setTitleDropdownOpen(false);
    setTitleOpenSnapshot('');
    setNewRelType('sequel');
    setNewRelTitle('');
    setNewRelUrl('');
    setCoverModalOpen(false);
    setRelatedQuery('');
    setMetaMessage('');
    setError('');
    setFetchingMeta(false);
    setCoverPreviewNonce(0);
    setIsRefreshingCover(false);
  }, [visible, editing]);

  const handleDecrementChapter = () => {
    const num = parseChapterNum(chapter);
    if (!Number.isFinite(num) || num <= 0) {
      setChapter('0');
      return;
    }
    const next = Math.max(0, Math.floor(num) - 1);
    setChapter(String(next));
  };

  const handleIncrementChapter = () => {
    setChapter((prev) => incrementChapterString(prev));
  };

  const applySiteStatus = (nextStatus: string) => {
    setSiteStatus(nextStatus);
    if (nextStatus === 'Hiatus') {
      setReleaseDay('hiatus');
    }
  };

  const handleFetchMetadata = () =>
    runReadingFormMetadataFetch({
      title, url, type, author, publisher, genres, coverUrl,
      siteStatus, customSiteStatus: '', latestChapter, siteRating, altTitles, relations,
      setType, setAuthor, setPublisher, setGenres, setCoverUrl,
      applySiteStatus, setLatestChapter, setSiteRating, setAltTitles,
      setRelations, setError, setFetchingMeta,
    });
  const handleAddManualAltTitle = () => {
    const clean = newAltTitle.trim();
    if (!clean) return;
    setAltTitles((prev) => mergeAltTitles(prev, [{ title: clean, source: 'manual' }]));
    setNewAltTitle('');
  };

  const handlePromoteAltTitle = (entry: AltTitle) => {
    const promotedTitle = entry.title.trim();
    if (!promotedTitle) return;
    const promotedKey = promotedTitle.toLowerCase();
    const activeTitleTrimmed = title.trim();
    const isFiltering = activeTitleTrimmed !== titleOpenSnapshot.trim();
    const oldPrimary = isFiltering ? titleOpenSnapshot.trim() : activeTitleTrimmed;
    const remaining = altTitles.filter(
      (a) => a.title.trim().toLowerCase() !== promotedKey
    );
    const nextAlts =
      oldPrimary && oldPrimary.toLowerCase() !== promotedKey
        ? mergeAltTitles(remaining, [{ title: oldPrimary, source: 'site' }])
        : remaining;
    setTitle(promotedTitle);
    setTitleOpenSnapshot(promotedTitle);
    setAltTitles(nextAlts);
    setTitleDropdownOpen(false);
    if (error) setError('');
  };

  const handleRemoveAltTitle = (targetTitle: string) => {
    const key = targetTitle.trim().toLowerCase();
    setAltTitles((prev) => prev.filter((a) => a.title.trim().toLowerCase() !== key));
  };

  const remainingAltTitles = useMemo(() => {
    const activeLower = title.trim().toLowerCase();
    return altTitles.filter((a) => a.title.trim().toLowerCase() !== activeLower);
  }, [altTitles, title]);

  const filteredAltTitles = useMemo(() => {
    const currentTrim = title.trim();
    const snapTrim = titleOpenSnapshot.trim();
    if (!currentTrim || currentTrim === snapTrim) {
      return remainingAltTitles;
    }
    const q = normalizeSearchText(currentTrim);
    if (!q) return remainingAltTitles;
    return remainingAltTitles.filter((a) => normalizeSearchText(a.title).includes(q));
  }, [remainingAltTitles, title, titleOpenSnapshot]);

  const handleAddRelation = () => {
    const cleanRelTitle = newRelTitle.trim();
    if (!cleanRelTitle) return;
    const cleanRelUrl = newRelUrl.trim();
    setRelations((prev) =>
      mergeRelations(prev, [
        {
          relation_type: newRelType,
          title: cleanRelTitle,
          source: 'manual',
          ...(cleanRelUrl ? { url: cleanRelUrl } : {}),
        },
      ])
    );
    setNewRelTitle('');
    setNewRelUrl('');
  };

  const handleRemoveRelation = (index: number) => {
    setRelations((prev) => prev.filter((_, idx) => idx !== index));
  };

  const toggleRelatedId = (id: string) => {
    setRelatedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const availableRelated = useMemo(() => {
    const normQ = normalizeSearchText(relatedQuery);
    return allReadings
      .filter((r) => r.id !== editing?.id)
      .filter((r) => {
        if (!normQ) return true;
        const altText = (r.altTitles || []).map((a) => a.title).join(' ');
        return normalizeSearchText(`${r.title} ${altText}`).includes(normQ);
      });
  }, [allReadings, editing?.id, relatedQuery]);

  const handleSubmit = () => {
    if (!title.trim()) {
      setError('O título é obrigatório.');
      return;
    }
    const parsedSiteRating = parseFloat(siteRating.replace(',', '.'));
    const parsedMarinateDays = Math.max(0, Math.floor(parseInt(marinateDays, 10) || 0));
    const parsedMarinateMin = Math.max(0, Math.floor(parseInt(marinateMinChapters, 10) || 0));
    const prevDays = Math.max(0, Math.floor(Number(editing?.marinateDays) || 0));
    const prevUntil = Math.max(0, Number(editing?.marinateUntil) || 0);
    const nextMarinateUntil =
      parsedMarinateDays <= 0
        ? 0
        : editing && parsedMarinateDays === prevDays && prevUntil > Date.now()
          ? prevUntil
          : Date.now() + parsedMarinateDays * 86_400_000;
    onSave({
      title: title.trim(),
      altTitles: normalizeAltTitles(altTitles),
      relations: normalizeRelations(relations),
      chapter: chapter.trim() || '0',
      latestChapter: latestChapter.trim(),
      type: type || 'Mangá',
      status: status || 'Lendo',
      siteStatus: siteStatus.trim(),
      url: url.trim(),
      publisher: publisher.trim(),
      author: author.trim(),
      genres: genres.trim(),
      tags: tags.trim(),
      coverUrl: coverUrl.trim(),
      releaseDay,
      rating,
      siteRating:
        Number.isFinite(parsedSiteRating) && parsedSiteRating > 0
          ? Math.round(Math.min(10, Math.max(0, parsedSiteRating)) * 10) / 10
          : 0,
      notes: notes.trim(),
      relatedIds,
      notificationsEnabled,
      marinateDays: parsedMarinateDays,
      marinateUntil: nextMarinateUntil,
      marinateMinChapters: parsedMarinateMin,
    });
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surfaceAlt,
      borderColor: colors.border,
      color: colors.text,
    },
  ];

  return (
    <ModalShell
      visible={visible}
      onClose={onClose}
      title={editing ? 'Editar Leitura' : 'Nova Leitura'}
      colors={colors}
    >
      <ScrollView
        style={styles.body}
        contentContainerStyle={[styles.bodyContent, { paddingBottom: 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        {error ? (
          <View style={[styles.alertBox, { backgroundColor: colors.danger + '22', borderColor: colors.danger }]}>
            <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>{error}</Text>
          </View>
        ) : null}

      {renderFormTopAndTitleSection({
        colors, coverUrl, url, coverPreviewNonce, setCoverPreviewNonce, setCoverModalOpen,
        isRefreshingCover, setIsRefreshingCover, title, setTitle, setTitleOpenSnapshot,
        titleDropdownOpen, setTitleDropdownOpen, titleOpenSnapshot, remainingAltTitles,
        filteredAltTitles, altTitles, handlePromoteAltTitle, handleRemoveAltTitle,
        newAltTitle, setNewAltTitle, handleAddManualAltTitle, metaMessage,
        isPcProxyEnv, error, setError, inputStyle,
      })}
      {renderFormFieldsSection({
        colors, inputStyle, chapter, setChapter, handleDecrementChapter, handleIncrementChapter,
        latestChapter, setLatestChapter, type, setType, setTypeTouched, status, setStatus,
        siteStatus, applySiteStatus, url, setUrl, author, setAuthor, publisher, setPublisher,
        genres, setGenres, tags, setTags, releaseDay, setReleaseDay,
        siteRating, setSiteRating, rating, setRating, notes, setNotes,
      })}
      {renderFormRelations({
        colors, inputStyle, relations, handleRemoveRelation, newRelType, setNewRelType,
        newRelTitle, setNewRelTitle, newRelUrl, setNewRelUrl,
        handleAddRelation, allReadings, relatedIds, toggleRelatedId,
        relatedQuery, setRelatedQuery, availableRelated,
        notificationsEnabled, setNotificationsEnabled, marinateDays, setMarinateDays,
        marinateUntil, marinateMinChapters, setMarinateMinChapters,
      })}
      </ScrollView>

      {renderFormStickyFooter({
        colors,
        editing,
        fetchingMeta,
        bottomInset: insets.bottom,
        onClose,
        handleFetchMetadata,
        handleSubmit,
      })}

      <CoverRecoveryModal
        visible={coverModalOpen}
        inline
        formMode
        initialTitle={title}
        initialCoverUrl={coverUrl}
        sourceUrl={url}
        colors={colors}
        onClose={() => setCoverModalOpen(false)}
        onSaveFormCoverUrl={(nextCoverUrl) => {
          setCoverUrl(nextCoverUrl);
          setCoverPreviewNonce((n) => n + 1);
          setCoverModalOpen(false);
        }}
      />
    </ModalShell>
  );
}
