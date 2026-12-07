import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  LAYOUT_PRESETS,
  PALETTES,
  READING_STATUSES,
  READING_TYPES,
  RELEASE_DAYS,
  RELEASE_SPECIAL_SCHEDULES,
  SITE_STATUSES,
} from '../config';
import { invalidateCoverCache } from '../imageCache';
import { clearAppLogs, getAppLogsText, loadAppLogs } from '../logger';
import { getOAuthRedirectUri } from '../supabase';
import {
  CLOUD_DESTINATIONS,
  getCloudRedirectUri,
  PROVIDER_LABELS,
  resolveEffectiveClientId,
  type CloudConfig,
  type CloudConnectOptions,
  type CloudDestination,
} from '../cloudSync';
import {
  computeStats,
  fetchCoversByTitle,
  fetchMetadataByTitle,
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
  parseTags,
  type AutoBackupEntry,
  type CoverSearchResult,
} from '../helpers';
import type { SiteRuleSnapshotEntry } from '../supabase';
import type {
  AltTitle,
  AppNotification,
  LayoutPreset,
  PaletteKey,
  Reading,
  RelationEntry,
  SupabaseConfig,
  SupabaseSession,
  ThemeColors,
  ThemeMode,
} from '../types';
import { AppIcon, type AppIconName } from './AppIcon';
import Svg, { Circle, Path } from 'react-native-svg';

function openExternalUrl(url?: string, onOpenUrl?: (url: string) => void) {
  const clean = String(url || '').trim();
  if (!clean) return;
  if (onOpenUrl) {
    onOpenUrl(clean);
    return;
  }
  Linking.openURL(clean).catch(() => {});
}

function formatDateTime(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${min}`;
}

interface ModalShellProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  colors: ThemeColors;
  headerRight?: React.ReactNode;
  inline?: boolean;
  children: React.ReactNode;
}

function ModalShell({
  visible,
  onClose,
  title,
  colors,
  headerRight,
  inline = false,
  children,
}: ModalShellProps) {
  const inner = (
    <KeyboardAvoidingView
      style={styles.overlay}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.headerActions}>
            {headerRight}
            <TouchableOpacity
              onPress={onClose}
              style={[styles.iconBtn, { backgroundColor: colors.surfaceAlt }]}
              accessibilityLabel="Fechar"
            >
              <AppIcon name="close" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>
        {children}
      </View>
    </KeyboardAvoidingView>
  );

  if (inline) {
    if (!visible) return null;
    return <View style={styles.inlineModalRoot}>{inner}</View>;
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {inner}
    </Modal>
  );
}

// ============================================================================
// 1. ReadingFormModal
// ============================================================================

export interface ReadingFormData {
  title: string;
  altTitles: AltTitle[];
  relations: RelationEntry[];
  chapter: string;
  latestChapter: string;
  type: string;
  status: string;
  siteStatus: string;
  url: string;
  publisher: string;
  author: string;
  genres: string;
  tags: string;
  coverUrl: string;
  releaseDay: string;
  rating: number;
  siteRating: number;
  notes: string;
  relatedIds: string[];
}

export type ReadingFormValues = ReadingFormData;

export interface ReadingFormModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (data: ReadingFormData) => void;
  editing?: Reading | null;
  allReadings: Reading[];
  colors: ThemeColors;
  isWide?: boolean;
}

function isPcProxyEnv(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.port === '48723'
  );
}

function CoverPreviewThumb({
  coverUrl,
  sourceUrl = '',
  nonce = 0,
  colors,
  style,
  iconSize = 24,
}: {
  coverUrl: string;
  sourceUrl?: string;
  nonce?: number;
  colors: ThemeColors;
  style: object;
  iconSize?: number;
}) {
  const normalized = normalizeCoverUrl(coverUrl);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [normalized, nonce]);

  const resolvedUri = useMemo(() => {
    if (!normalized) return '';
    if (Platform.OS === 'web') {
      const strategies = isPcProxyEnv() ? (['pcProxy', 'direct'] as const) : (['direct'] as const);
      const strategy = strategies[attempt];
      if (!strategy) return '';
      if (strategy === 'pcProxy') {
        return `/img-proxy?url=${encodeURIComponent(normalized)}&ref=${encodeURIComponent(sourceUrl || '')}${nonce ? `&refresh=1&v=${nonce}` : ''}`;
      }
      return nonce
        ? `${normalized}${normalized.includes('?') ? '&' : '?'}_r=${nonce}`
        : normalized;
    }
    const strategies = ['direct', 'wsrv'] as const;
    const strategy = strategies[attempt];
    if (!strategy) return '';
    if (strategy === 'wsrv') {
      return `https://wsrv.nl/?url=${encodeURIComponent(normalized)}&w=400&output=webp`;
    }
    return normalized;
  }, [attempt, nonce, normalized, sourceUrl]);

  return (
    <View
      style={[
        style,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
      ]}
    >
      {resolvedUri ? (
        <Image
          key={`${attempt}-${resolvedUri}`}
          source={{ uri: resolvedUri }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
          onError={() => setAttempt((prev) => prev + 1)}
        />
      ) : (
        <AppIcon name="book" size={iconSize} color={colors.textMuted} />
      )}
    </View>
  );
}

export function ReadingFormModal({
  visible,
  onClose,
  onSave,
  editing,
  allReadings,
  colors,
  isWide = false,
}: ReadingFormModalProps) {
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

  const handleFetchMetadata = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setMetaMessage('Informe o título antes de buscar dados.');
      return;
    }
    setFetchingMeta(true);
    setMetaMessage('');
    try {
      const meta = await fetchMetadataByTitle(cleanTitle, url.trim());
      if (!meta) {
        setMetaMessage('Nenhum dado encontrado para este título.');
        return;
      }
      let updatedCount = 0;
      if (meta.coverUrl) {
        const oldNorm = normalizeCoverUrl(coverUrl);
        const newNorm = normalizeCoverUrl(meta.coverUrl);
        if (Platform.OS === 'web' && oldNorm && oldNorm !== newNorm) {
          const isPcProxy =
            typeof window !== 'undefined' &&
            (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
            window.location.port === '48723';
          void invalidateCoverCache(oldNorm, url.trim(), isPcProxy);
        }
        setCoverUrl(meta.coverUrl);
        setCoverPreviewNonce((n) => n + 1);
        updatedCount++;
      }
      if (meta.author) {
        setAuthor(meta.author);
        updatedCount++;
      }
      if (meta.genres) {
        setGenres(meta.genres);
        updatedCount++;
      }
      if (meta.type) {
        setType(meta.type);
        setTypeTouched(true);
        updatedCount++;
      }
      if (meta.siteStatus) {
        applySiteStatus(meta.siteStatus);
        updatedCount++;
      }
      if (meta.siteRating && meta.siteRating > 0) {
        setSiteRating(String(meta.siteRating));
        updatedCount++;
      }
      if (meta.latestChapter) {
        setLatestChapter(meta.latestChapter);
        updatedCount++;
      }

      const nextAltTitles = mergeAltTitles(
        altTitles,
        cleanTitle ? [{ title: cleanTitle, source: 'site' }] : undefined,
        meta.altTitles
      );
      setAltTitles(nextAltTitles);

      if (Array.isArray(meta.relations) && meta.relations.length > 0) {
        setRelations((prev) => mergeRelations(prev, meta.relations));
        updatedCount++;
      }

      setMetaMessage(
        updatedCount > 0
          ? `Atualizado(s) ${updatedCount} campo(s) via ${meta.publisher || 'busca'}.`
          : 'Metadados atualizados.'
      );
    } catch {
      setMetaMessage('Erro ao buscar metadados.');
    } finally {
      setFetchingMeta(false);
    }
  };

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
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        {error ? (
          <View style={[styles.alertBox, { backgroundColor: colors.danger + '22', borderColor: colors.danger }]}>
            <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '600' }}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Nome da obra *</Text>
          <TouchableOpacity
            onPress={handleFetchMetadata}
            disabled={fetchingMeta}
            accessibilityLabel="Buscar dados"
            style={[
              styles.metaBtn,
              {
                backgroundColor: colors.accent + '22',
                borderColor: colors.accent,
                opacity: fetchingMeta ? 0.6 : 1,
              },
            ]}
          >
            {fetchingMeta ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <AppIcon name="sparkles" size={13} color={colors.accent} />
                <Text style={[styles.metaBtnText, { color: colors.accent }]}>Buscar dados</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
        <View style={styles.comboboxWrap}>
          <View style={styles.comboboxInputRow}>
            <TextInput
              value={title}
              onFocus={() => {
                if (!titleDropdownOpen) {
                  setTitleOpenSnapshot(title);
                  setTitleDropdownOpen(true);
                }
              }}
              onChangeText={(v: string) => {
                setTitle(v);
                if (!titleDropdownOpen) {
                  setTitleDropdownOpen(true);
                }
                if (error) setError('');
              }}
              placeholder="Ex: Solo Leveling"
              placeholderTextColor={colors.textMuted}
              style={[...inputStyle, styles.flex1, { paddingRight: 44 }]}
            />
            <TouchableOpacity
              onPress={() => {
                if (!titleDropdownOpen) {
                  setTitleOpenSnapshot(title);
                }
                setTitleDropdownOpen((prev) => !prev);
              }}
              accessibilityLabel="Alternar títulos alternativos"
              style={[
                styles.comboboxToggleBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              {remainingAltTitles.length > 0 ? (
                <Text style={[styles.comboboxBadgeText, { color: colors.accent }]}>
                  {remainingAltTitles.length}
                </Text>
              ) : null}
              <AppIcon
                name={titleDropdownOpen ? 'chevronUp' : 'chevronDown'}
                size={14}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          </View>

          {titleDropdownOpen ? (
            <View
              style={[
                styles.comboboxDropdown,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <ScrollView
                style={styles.comboboxListScroll}
                contentContainerStyle={styles.comboboxListContent}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
              >
                {filteredAltTitles.length > 0 ? (
                  filteredAltTitles.map((entry) => (
                    <View
                      key={entry.title.toLowerCase()}
                      style={[
                        styles.comboboxOptionRow,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <TouchableOpacity
                        style={styles.comboboxOptionMain}
                        onPress={() => handlePromoteAltTitle(entry)}
                        accessibilityLabel={`Definir "${entry.title}" como título principal`}
                      >
                        <Text
                          style={[styles.altTitleText, { color: colors.text }]}
                          numberOfLines={2}
                        >
                          {entry.title}
                        </Text>
                        <View style={styles.altTitleMetaRow}>
                          <View
                            style={[
                              styles.altTitleBadge,
                              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                            ]}
                          >
                            <Text style={[styles.altTitleBadgeText, { color: colors.textMuted }]}>
                              {entry.source}
                            </Text>
                          </View>
                          {entry.lang ? (
                            <View
                              style={[
                                styles.altTitleBadge,
                                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                              ]}
                            >
                              <Text style={[styles.altTitleBadgeText, { color: colors.accent }]}>
                                {entry.lang}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleRemoveAltTitle(entry.title)}
                        accessibilityLabel={`Remover título alternativo "${entry.title}"`}
                        style={[
                          styles.altTitleRemoveBtn,
                          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                        ]}
                      >
                        <AppIcon name="close" size={12} color={colors.textMuted} />
                      </TouchableOpacity>
                    </View>
                  ))
                ) : (
                  <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 2 }]}>
                    {remainingAltTitles.length === 0
                      ? 'Nenhum título alternativo cadastrado.'
                      : 'Nenhum título alternativo correspondente.'}
                  </Text>
                )}
              </ScrollView>

              <View
                style={[
                  styles.comboboxStickyFooter,
                  { backgroundColor: colors.surface, borderTopColor: colors.border },
                ]}
              >
                <Text style={[styles.comboboxFooterLabel, { color: colors.textMuted }]}>
                  Adicionar título alternativo
                </Text>
                <View style={styles.altTitleAddRow}>
                  <TextInput
                    value={newAltTitle}
                    onChangeText={setNewAltTitle}
                    onSubmitEditing={handleAddManualAltTitle}
                    placeholder="Novo título alternativo..."
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      styles.flex1,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: colors.border,
                        color: colors.text,
                        paddingVertical: 6,
                      },
                    ]}
                  />
                  <TouchableOpacity
                    onPress={handleAddManualAltTitle}
                    disabled={!newAltTitle.trim()}
                    accessibilityLabel="Adicionar título alternativo"
                    style={[
                      styles.altTitleAddBtn,
                      {
                        backgroundColor: colors.accent,
                        opacity: newAltTitle.trim() ? 1 : 0.45,
                      },
                    ]}
                  >
                    <AppIcon name="plus" size={16} color={colors.accentText} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : null}
        </View>
        {metaMessage ? (
          <Text style={[styles.helperText, { color: colors.textMuted }]}>{metaMessage}</Text>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Capítulo Atual</Text>
            <View style={styles.chapterRow}>
              <TouchableOpacity
                onPress={handleDecrementChapter}
                accessibilityLabel="Diminuir capítulo"
                style={[
                  styles.stepBtn,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.stepBtnText, { color: colors.text }]}>-1</Text>
              </TouchableOpacity>
              <TextInput
                value={chapter}
                onChangeText={setChapter}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                style={[...inputStyle, styles.chapterInput]}
              />
              <TouchableOpacity
                onPress={handleIncrementChapter}
                accessibilityLabel="Aumentar capítulo"
                style={[
                  styles.stepBtn,
                  { backgroundColor: colors.accent, borderColor: colors.accent },
                ]}
              >
                <Text style={[styles.stepBtnText, { color: colors.accentText }]}>+1</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Último / Total Cap.</Text>
            <TextInput
              value={latestChapter}
              onChangeText={setLatestChapter}
              keyboardType="numeric"
              placeholder="Ex: 120"
              placeholderTextColor={colors.textMuted}
              style={[...inputStyle, { textAlign: 'center', fontWeight: '700' }]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: colors.textMuted }]}>Tipo</Text>
        <View style={styles.chipsWrap}>
          {READING_TYPES.map((item) => {
            const active = type === item;
            return (
              <TouchableOpacity
                key={item}
                onPress={() => {
                  setType(item);
                  setTypeTouched(true);
                }}
                accessibilityLabel={`Selecionar tipo: ${item}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.surfaceAlt,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.accentText : colors.text },
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.textMuted }]}>Status</Text>
        <View style={styles.chipsWrap}>
          {READING_STATUSES.map((item) => {
            const active = status === item;
            return (
              <TouchableOpacity
                key={item}
                onPress={() => setStatus(item)}
                accessibilityLabel={`Selecionar status: ${item}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.surfaceAlt,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.accentText : colors.text },
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.textMuted }]}>Status no site (Obra)</Text>
        <View style={styles.chipsWrap}>
          {SITE_STATUSES.map((item) => {
            const active = siteStatus === item;
            return (
              <TouchableOpacity
                key={item}
                onPress={() => applySiteStatus(active ? '' : item)}
                accessibilityLabel={`Selecionar status no site: ${item}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.surfaceAlt,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.accentText : colors.text },
                  ]}
                >
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.textMuted }]}>URL da Leitura</Text>
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder="https://..."
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="url"
          style={inputStyle}
        />

        <View style={styles.twoCol}>
          <View style={styles.flex1}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Autor</Text>
            <TextInput
              value={author}
              onChangeText={setAuthor}
              placeholder="Autor / Artista"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
          <View style={styles.flex1}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Editora / Scan</Text>
            <TextInput
              value={publisher}
              onChangeText={setPublisher}
              placeholder="Ex: Webtoon, Asura"
              placeholderTextColor={colors.textMuted}
              style={inputStyle}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: colors.textMuted }]}>Gêneros</Text>
        <TextInput
          value={genres}
          onChangeText={setGenres}
          placeholder="Ação, Fantasia, Aventura"
          placeholderTextColor={colors.textMuted}
          style={inputStyle}
        />

        <Text style={[styles.label, { color: colors.textMuted }]}>Tags</Text>
        <TextInput
          value={tags}
          onChangeText={setTags}
          placeholder="favorito, semanal, colorido"
          placeholderTextColor={colors.textMuted}
          style={inputStyle}
        />

        <Text style={[styles.label, { color: colors.textMuted }]}>Dia de lançamento / Periodicidade</Text>
        <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 2, marginBottom: 6 }]}>
          Você pode selecionar mais de um dia da semana.
        </Text>
        {(() => {
          const { days: selectedDays, special: selectedSpecial } = parseReleaseSchedule(releaseDay);
          const hasSelection = selectedDays.length > 0 || Boolean(selectedSpecial);
          return (
            <View style={styles.chipsWrap}>
              <TouchableOpacity
                onPress={() => setReleaseDay('')}
                accessibilityLabel="Nenhum dia de lançamento"
                style={[
                  styles.chip,
                  {
                    backgroundColor: !hasSelection ? colors.accent : colors.surfaceAlt,
                    borderColor: !hasSelection ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: !hasSelection ? colors.accentText : colors.text },
                  ]}
                >
                  Nenhum
                </Text>
              </TouchableOpacity>
              {RELEASE_DAYS.map((d) => {
                const active = selectedDays.includes(d.value);
                return (
                  <TouchableOpacity
                    key={d.value}
                    onPress={() => {
                      const nextDays = active
                        ? selectedDays.filter((item) => item !== d.value)
                        : [...selectedDays, d.value].sort((a, b) => Number(a) - Number(b));
                      setReleaseDay(nextDays.join(','));
                    }}
                    accessibilityLabel={`Selecionar dia: ${d.label}`}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceAlt,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.accentText : colors.text },
                      ]}
                    >
                      {d.short}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {RELEASE_SPECIAL_SCHEDULES.map((sched) => {
                const active = selectedSpecial === sched.value;
                return (
                  <TouchableOpacity
                    key={sched.value}
                    onPress={() => setReleaseDay(active ? '' : sched.value)}
                    accessibilityLabel={`Selecionar periodicidade: ${sched.label}`}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accent : colors.surfaceAlt,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.accentText : colors.text },
                      ]}
                    >
                      {sched.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          );
        })()}

        <Text style={[styles.label, { color: colors.textMuted }]}>Avaliação do site</Text>
        <TextInput
          value={siteRating}
          onChangeText={setSiteRating}
          placeholder="Ex: 8.5 (0 a 10)"
          placeholderTextColor={colors.textMuted}
          keyboardType="decimal-pad"
          style={inputStyle}
        />

        <Text style={[styles.label, { color: colors.textMuted }]}>Avaliação</Text>
        <View style={[styles.starsRow, { flexWrap: 'wrap' }]}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((star) => {
            const active = star <= rating;
            return (
              <TouchableOpacity
                key={star}
                onPress={() => setRating(rating === star ? 0 : star)}
                accessibilityLabel={`Avaliar com ${star} estrela${star > 1 ? 's' : ''}`}
                style={styles.starBtn}
              >
                <AppIcon
                  name={active ? 'star' : 'starOutline'}
                  size={20}
                  color={active ? colors.warning : colors.border}
                />
              </TouchableOpacity>
            );
          })}
          {rating > 0 ? (
            <Text style={[styles.helperText, { color: colors.textMuted, marginLeft: 8 }]}>
              {rating}/10
            </Text>
          ) : null}
        </View>

        <Text style={[styles.label, { color: colors.textMuted }]}>Notas</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Anotações pessoais..."
          placeholderTextColor={colors.textMuted}
          multiline
          numberOfLines={3}
          style={[...inputStyle, styles.textArea]}
        />

        <Text style={[styles.label, { color: colors.textMuted }]}>
          Sequências e Prequels ({relations.length})
        </Text>
        <View
          style={[
            styles.altTitlesBox,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          {relations.length > 0 ? (
            <View style={styles.altTitlesList}>
              {relations.map((rel, idx) => (
                <View
                  key={`${rel.relation_type}-${rel.title}-${idx}`}
                  style={[
                    styles.relationItemRow,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.altTitleMetaRow}>
                      <View
                        style={[
                          styles.altTitleBadge,
                          {
                            backgroundColor:
                              rel.relation_type === 'sequel' ? '#38bdf822' : '#a855f722',
                            borderColor:
                              rel.relation_type === 'sequel' ? '#38bdf8' : '#a855f7',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.altTitleBadgeText,
                            {
                              color:
                                rel.relation_type === 'sequel' ? '#38bdf8' : '#a855f7',
                            },
                          ]}
                        >
                          {rel.relation_type === 'sequel' ? '⏭ Sequência' : '⏮ Prequel'}
                        </Text>
                      </View>
                      {rel.source ? (
                        <View
                          style={[
                            styles.altTitleBadge,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.altTitleBadgeText, { color: colors.textMuted }]}>
                            {rel.source}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={[styles.altTitleText, { color: colors.text }]} numberOfLines={2}>
                      {rel.title}
                    </Text>
                    {rel.url ? (
                      <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
                        {rel.url}
                      </Text>
                    ) : null}
                  </View>
                  <TouchableOpacity
                    onPress={() => handleRemoveRelation(idx)}
                    accessibilityLabel={`Remover relação ${rel.title}`}
                    style={[
                      styles.altTitleRemoveBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="close" size={12} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhuma sequência ou prequel cadastrada.
            </Text>
          )}

          <View style={styles.relationAddBox}>
            <View style={styles.relationTypeToggle}>
              {(['sequel', 'prequel'] as const).map((rt) => {
                const active = newRelType === rt;
                return (
                  <TouchableOpacity
                    key={rt}
                    onPress={() => setNewRelType(rt)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.accent : colors.surface,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.accentText : colors.text },
                      ]}
                    >
                      {rt === 'sequel' ? '⏭ Sequência' : '⏮ Prequel'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              value={newRelTitle}
              onChangeText={setNewRelTitle}
              placeholder="Título da sequência/prequel..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                  paddingVertical: 7,
                },
              ]}
            />
            <View style={styles.altTitleAddRow}>
              <TextInput
                value={newRelUrl}
                onChangeText={setNewRelUrl}
                placeholder="URL opcional (https://...)"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                keyboardType="url"
                style={[
                  styles.input,
                  styles.flex1,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.text,
                    paddingVertical: 7,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={handleAddRelation}
                disabled={!newRelTitle.trim()}
                accessibilityLabel="Adicionar relação"
                style={[
                  styles.relationAddBtn,
                  {
                    backgroundColor: colors.accent,
                    opacity: newRelTitle.trim() ? 1 : 0.45,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: colors.accentText }]}>+ Adicionar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {allReadings.length > 1 ? (
          <>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              Leituras Relacionadas ({relatedIds.length})
            </Text>
            <Text style={[styles.helperText, { color: colors.textMuted, marginBottom: 6 }]}>
              Vincule continuações, prequels ou spin-offs para navegar entre obras relacionadas diretamente pelo card.
            </Text>
            <TextInput
              value={relatedQuery}
              onChangeText={setRelatedQuery}
              placeholder="Filtrar leituras para vincular..."
              placeholderTextColor={colors.textMuted}
              style={[...inputStyle, { marginBottom: 8 }]}
            />
            <View style={styles.chipsWrap}>
              {availableRelated.slice(0, 20).map((r) => {
                const selected = relatedIds.includes(r.id);
                return (
                  <TouchableOpacity
                    key={r.id}
                    onPress={() => toggleRelatedId(r.id)}
                    accessibilityLabel={`Vincular obra relacionada: ${r.title}`}
                    style={[
                      styles.chip,
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: selected ? colors.accent : colors.surfaceAlt,
                        borderColor: selected ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    {selected ? (
                      <AppIcon name="check" size={12} color={colors.accentText} />
                    ) : null}
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? colors.accentText : colors.text },
                      ]}
                      numberOfLines={1}
                    >
                      {r.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        ) : null}

        <View
          style={[
            styles.coverFooterCard,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          <CoverPreviewThumb
            coverUrl={coverUrl}
            sourceUrl={url}
            nonce={coverPreviewNonce}
            colors={colors}
            style={styles.coverFooterPreview}
            iconSize={22}
          />
          <View style={styles.coverFooterInfo}>
            <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 13 }]}>Capa</Text>
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={1}>
              {coverUrl.trim() ? coverUrl.trim() : 'Nenhuma capa definida'}
            </Text>
            <View style={styles.coverFooterActions}>
              <TouchableOpacity
                disabled={!coverUrl.trim() || isRefreshingCover}
                accessibilityLabel="Recarregar Capa"
                onPress={async () => {
                  const normalized = normalizeCoverUrl(coverUrl);
                  if (!normalized || isRefreshingCover) return;
                  setIsRefreshingCover(true);
                  try {
                    await invalidateCoverCache(normalized, url, isPcProxyEnv());
                    setCoverPreviewNonce((n) => n + 1);
                  } finally {
                    setIsRefreshingCover(false);
                  }
                }}
                style={[
                  styles.coverRefreshBtn,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    opacity: !coverUrl.trim() || isRefreshingCover ? 0.5 : 1,
                  },
                ]}
              >
                {isRefreshingCover ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <AppIcon name="refresh" size={14} color={colors.accent} />
                )}
                <Text style={[styles.coverRefreshText, { color: colors.text }]}>
                  Recarregar Capa
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setCoverModalOpen(true)}
                accessibilityLabel="Editar a URL da capa"
                {...(Platform.OS === 'web'
                  ? ({
                      title: 'Editar a URL da capa',
                      'data-tooltip': 'Editar a URL da capa',
                    } as Record<string, unknown>)
                  : {})}
                style={[
                  styles.coverEditPencilBtn,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                ]}
              >
                <AppIcon name="pencil" size={15} color={colors.accent} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.footerBtns}>
          <TouchableOpacity
            onPress={onClose}
            accessibilityLabel="Cancelar"
            style={[
              styles.secondaryBtn,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.btnText, { color: colors.text }]}>Cancelar</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleSubmit}
            accessibilityLabel={editing ? 'Salvar alterações' : 'Adicionar leitura'}
            style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.btnText, { color: colors.accentText }]}>
              {editing ? 'Salvar Alterações' : 'Adicionar Leitura'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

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

// ============================================================================
// 2. NotificationsModal
// ============================================================================

export interface NotificationsModalProps {
  visible: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onMarkSelectedRead: (ids: string[]) => void;
  onDeleteSelected: (ids: string[]) => void;
  onToggleRead: (id: string) => void;
  onDelete: (id: string) => void;
  onOpenUrl?: (url: string) => void;
  colors: ThemeColors;
}

export function NotificationsModal({
  visible,
  onClose,
  notifications,
  onMarkSelectedRead,
  onDeleteSelected,
  onToggleRead,
  onDelete,
  onOpenUrl,
  colors,
}: NotificationsModalProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (!visible) {
      setSelectMode(false);
      setSelectedIds(new Set());
    }
  }, [visible]);

  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      const validIds = new Set(notifications.map((n) => n.id));
      const next = new Set<string>();
      for (const id of prev) {
        if (validIds.has(id)) next.add(id);
      }
      return next.size === prev.size ? prev : next;
    });
  }, [notifications]);

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkMarkRead = () => {
    const targetIds =
      selectedIds.size > 0
        ? Array.from(selectedIds)
        : notifications.map((n) => n.id);
    if (targetIds.length === 0) return;
    onMarkSelectedRead(targetIds);
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const handleBulkDelete = () => {
    const targetIds =
      selectedIds.size > 0
        ? Array.from(selectedIds)
        : notifications.map((n) => n.id);
    if (targetIds.length === 0) return;
    onDeleteSelected(targetIds);
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const markReadHint = 'Marcar selecionadas como lidas (ou todas se nenhuma estiver selecionada)';
  const deleteHint = 'Apagar selecionadas (ou todas se nenhuma estiver selecionada)';

  return (
    <ModalShell
      visible={visible}
      onClose={onClose}
      title={`Notificações${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
      colors={colors}
    >
      {notifications.length > 0 ? (
        <View
          style={[
            styles.notifToolbar,
            { borderBottomColor: colors.border, backgroundColor: colors.surfaceAlt },
          ]}
        >
          <TouchableOpacity
            onPress={() => {
              setSelectMode((prev) => !prev);
              setSelectedIds(new Set());
            }}
            accessibilityLabel={selectMode ? 'Cancelar seleção' : 'Selecionar notificações'}
            style={[
              styles.notifToolbarBtn,
              {
                backgroundColor: selectMode ? colors.accent : colors.surface,
                borderColor: selectMode ? colors.accent : colors.border,
              },
            ]}
          >
            <AppIcon
              name={selectMode ? 'close' : 'check'}
              size={13}
              color={selectMode ? colors.accentText : colors.text}
            />
            <Text
              style={[
                styles.notifToolbarBtnText,
                { color: selectMode ? colors.accentText : colors.text },
              ]}
            >
              {selectMode
                ? `Cancelar${selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}`
                : 'Selecionar'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleBulkMarkRead}
            accessibilityLabel={markReadHint}
            {...(Platform.OS === 'web'
              ? ({ title: markReadHint, 'data-tooltip': markReadHint } as Record<string, unknown>)
              : {})}
            style={[
              styles.notifToolbarBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <AppIcon name="check" size={13} color={colors.accent} />
            <Text style={[styles.notifToolbarBtnText, { color: colors.accent }]}>
              Marcar como lidas
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleBulkDelete}
            accessibilityLabel={deleteHint}
            {...(Platform.OS === 'web'
              ? ({ title: deleteHint, 'data-tooltip': deleteHint } as Record<string, unknown>)
              : {})}
            style={[
              styles.notifToolbarBtn,
              { backgroundColor: colors.surface, borderColor: colors.danger + '66' },
            ]}
          >
            <AppIcon name="trash" size={13} color={colors.danger} />
            <Text style={[styles.notifToolbarBtnText, { color: colors.danger }]}>
              Apagar
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {notifications.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Nenhuma notificação no momento.
            </Text>
          </View>
        ) : (
          notifications.map((notif) => {
            const hasUrl = Boolean(notif.url && notif.url.trim());
            const isSelected = selectedIds.has(notif.id);
            const rawType = String(notif.type || '').toLowerCase();
            const notifMeta =
              rawType === 'error'
                ? { label: 'ERRO', color: colors.danger, icon: 'alert' as const }
                : rawType === 'chapter' || rawType === 'new_chapter'
                  ? { label: 'NOVO CAP.', color: colors.success, icon: 'sparkles' as const }
                  : { label: 'AVISO', color: colors.warning, icon: 'info' as const };
            const cardStyle = [
              styles.notifCardBlock,
              {
                backgroundColor: notif.isRead
                  ? notifMeta.color + '0F'
                  : notifMeta.color + '22',
                borderColor: isSelected
                  ? colors.accent
                  : notif.isRead
                    ? colors.border
                    : notifMeta.color + '88',
                borderLeftWidth: 4,
                borderLeftColor: isSelected ? colors.accent : notifMeta.color,
              },
            ];
            const cardInner = (
              <>
                <View style={styles.notifTopRow}>
                  <View style={styles.notifTopLeft}>
                    {selectMode ? (
                      <TouchableOpacity
                        onPress={() => toggleSelectId(notif.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: isSelected }}
                        accessibilityLabel={
                          isSelected ? 'Desmarcar notificação' : 'Selecionar notificação'
                        }
                        style={[
                          styles.notifCheckbox,
                          {
                            borderColor: isSelected ? colors.accent : colors.border,
                            backgroundColor: isSelected ? colors.accent : colors.surface,
                          },
                        ]}
                      >
                        {isSelected ? (
                          <AppIcon name="check" size={12} color={colors.accentText} />
                        ) : null}
                      </TouchableOpacity>
                    ) : null}
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 999,
                        backgroundColor: notifMeta.color + '24',
                        borderWidth: 1,
                        borderColor: notifMeta.color + '55',
                      }}
                    >
                      <AppIcon name={notifMeta.icon} size={11} color={notifMeta.color} />
                      <Text style={{ fontSize: 10, fontWeight: '700', color: notifMeta.color }}>
                        {notifMeta.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.notifActions}>
                    <TouchableOpacity
                      onPress={() => onToggleRead(notif.id)}
                      style={[
                        styles.smallActionBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                      accessibilityLabel={
                        notif.isRead ? 'Marcar como não lida' : 'Marcar como lida'
                      }
                    >
                      {notif.isRead ? (
                        <Text style={{ fontSize: 12, color: colors.textMuted }}>○</Text>
                      ) : (
                        <AppIcon name="check" size={14} color={colors.success} />
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => onDelete(notif.id)}
                      style={[
                        styles.smallActionBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                      accessibilityLabel="Excluir notificação"
                    >
                      <AppIcon name="close" size={14} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.notifTextBlock}>
                  <Text
                    style={[
                      styles.cardTitle,
                      { color: colors.text, fontWeight: notif.isRead ? '600' : '700' },
                    ]}
                    numberOfLines={2}
                  >
                    {!notif.isRead ? '● ' : ''}
                    {notif.title}
                  </Text>
                  {notif.message ? (
                    <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                      {notif.message}
                    </Text>
                  ) : null}
                  <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
                    {formatDateTime(notif.createdAt)}
                    {!selectMode && hasUrl ? ' · Toque para abrir' : ''}
                  </Text>
                </View>
              </>
            );

            if (selectMode || hasUrl) {
              return (
                <TouchableOpacity
                  key={notif.id}
                  activeOpacity={0.75}
                  accessibilityLabel={
                    selectMode
                      ? `Selecionar notificação: ${notif.title}`
                      : `Abrir notificação: ${notif.title}`
                  }
                  onPress={() => {
                    if (selectMode) {
                      toggleSelectId(notif.id);
                      return;
                    }
                    if (!notif.isRead) onToggleRead(notif.id);
                    openExternalUrl(notif.url, onOpenUrl);
                  }}
                  style={cardStyle}
                >
                  {cardInner}
                </TouchableOpacity>
              );
            }

            return (
              <View key={notif.id} style={cardStyle}>
                {cardInner}
              </View>
            );
          })
        )}
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 3. ScheduleModal
// ============================================================================

export interface ScheduleModalProps {
  visible: boolean;
  onClose: () => void;
  readings: Reading[];
  onSelectReading: (reading: Reading) => void;
  colors: ThemeColors;
}

export function ScheduleModal({
  visible,
  onClose,
  readings,
  onSelectReading,
  colors,
}: ScheduleModalProps) {
  const todayValue = String(new Date().getDay());

  const { groupedDays, groupedSpecial } = useMemo(() => {
    const daysMap: Record<string, Reading[]> = {};
    const specialMap: Record<string, Reading[]> = {};
    for (const d of RELEASE_DAYS) daysMap[d.value] = [];
    for (const s of RELEASE_SPECIAL_SCHEDULES) specialMap[s.value] = [];
    for (const r of readings) {
      const { days, special } = parseReleaseSchedule(r.releaseDay);
      for (const d of days) {
        if (daysMap[d]) daysMap[d].push(r);
      }
      if (special && specialMap[special]) {
        specialMap[special].push(r);
      }
    }
    return { groupedDays: daysMap, groupedSpecial: specialMap };
  }, [readings]);

  return (
    <ModalShell visible={visible} onClose={onClose} title="Agenda Semanal" colors={colors}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {RELEASE_DAYS.map((day) => {
          const isToday = day.value === todayValue;
          const items = groupedDays[day.value] || [];
          return (
            <View
              key={day.value}
              style={[
                styles.daySection,
                {
                  backgroundColor: isToday ? colors.accent + '14' : colors.surfaceAlt,
                  borderColor: isToday ? colors.accent : colors.border,
                },
              ]}
            >
              <View style={styles.dayHeader}>
                <Text
                  style={[
                    styles.dayTitle,
                    { color: isToday ? colors.accent : colors.text },
                  ]}
                >
                  {day.label}
                  {isToday ? ' (Hoje)' : ''}
                </Text>
                <Text style={[styles.dayCount, { color: colors.textMuted }]}>
                  {items.length}
                </Text>
              </View>

              {items.length === 0 ? (
                <Text style={[styles.emptyDayText, { color: colors.textMuted }]}>
                  Sem lançamentos agendados
                </Text>
              ) : (
                items.map((item) => {
                  const schedLabel = formatReleaseSchedule(item.releaseDay);
                  return (
                    <TouchableOpacity
                      key={`${day.value}-${item.id}`}
                      onPress={() => onSelectReading(item)}
                      accessibilityLabel={`Abrir obra: ${item.title}`}
                      style={[
                        styles.scheduleItem,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.scheduleTitle, { color: colors.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={[styles.scheduleMeta, { color: colors.textMuted }]}>
                        Cap. {item.chapter || '0'} · {item.status || 'Lendo'}
                        {schedLabel ? ` · ${schedLabel}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          );
        })}

        {RELEASE_SPECIAL_SCHEDULES.map((sched) => {
          const items = groupedSpecial[sched.value] || [];
          if (items.length === 0) return null;
          return (
            <View
              key={sched.value}
              style={[
                styles.daySection,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.dayHeader}>
                <Text style={[styles.dayTitle, { color: colors.text }]}>
                  {sched.label}
                </Text>
                <Text style={[styles.dayCount, { color: colors.textMuted }]}>
                  {items.length}
                </Text>
              </View>

              {items.map((item) => (
                <TouchableOpacity
                  key={`${sched.value}-${item.id}`}
                  onPress={() => onSelectReading(item)}
                  accessibilityLabel={`Abrir obra: ${item.title}`}
                  style={[
                    styles.scheduleItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.scheduleTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.scheduleMeta, { color: colors.textMuted }]}>
                    Cap. {item.chapter || '0'} · {item.status || 'Lendo'} · {formatReleaseSchedule(item.releaseDay)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 4. StatsModal
// ============================================================================

export interface StatsModalProps {
  visible: boolean;
  onClose: () => void;
  readings: Reading[];
  colors: ThemeColors;
  isWide?: boolean;
}

export function StatsModal({ visible, onClose, readings, colors, isWide }: StatsModalProps) {
  const { width } = useWindowDimensions();
  const effectiveIsWide = isWide ?? width >= 768;
  const [filterSite, setFilterSite] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterGenre, setFilterGenre] = useState('');
  const [hoveredPieSlice, setHoveredPieSlice] = useState<{
    chart: 'status' | 'type';
    label: string;
    pct: string;
    count: number;
  } | null>(null);
  const genreScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const genreScrollX = useRef(0);
  const genreDragRef = useRef<{ active: boolean; startX: number; scrollLeft: number }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
  });

  const { availableSites, availableTypes, availableGenres } = useMemo(() => {
    const sitesMap = new Map<string, string>();
    const typesSet = new Set<string>();
    const genresMap = new Map<string, string>();

    for (const r of readings) {
      const pub = String(r.publisher || '').trim();
      let siteName = pub;
      if (!siteName && r.url) {
        try {
          siteName = new URL(r.url).hostname.replace(/^www\./i, '');
        } catch {
          siteName = '';
        }
      }
      if (siteName && !sitesMap.has(siteName.toLowerCase())) {
        sitesMap.set(siteName.toLowerCase(), siteName);
      }

      typesSet.add(r.type || 'Mangá');

      for (const g of parseTags(r.genres)) {
        if (!genresMap.has(g.toLowerCase())) {
          genresMap.set(g.toLowerCase(), g);
        }
      }
    }

    return {
      availableSites: Array.from(sitesMap.values()).sort((a, b) => a.localeCompare(b)),
      availableTypes: Array.from(typesSet).sort((a, b) => a.localeCompare(b)),
      availableGenres: Array.from(genresMap.values()).sort((a, b) => a.localeCompare(b)),
    };
  }, [readings]);

  const stats = useMemo(
    () =>
      computeStats(readings, {
        site: filterSite || undefined,
        type: filterType || undefined,
        genre: filterGenre || undefined,
      }),
    [readings, filterSite, filterType, filterGenre]
  );
  const maxDaily = useMemo(
    () => Math.max(1, ...stats.dailyActivity.map((d) => d.count)),
    [stats.dailyActivity]
  );

  const statusEntries = Object.entries(stats.byStatus).sort((a, b) => b[1] - a[1]);
  const typeEntries = Object.entries(stats.byType).sort((a, b) => b[1] - a[1]);
  const genreEntries = Object.entries(stats.byGenre || {}).sort(
    (a, b) => b[1].count - a[1].count || b[1].chapters - a[1].chapters
  );
  const maxGenreCount = useMemo(
    () => Math.max(1, ...genreEntries.map(([, info]) => info.count)),
    [genreEntries]
  );

  const piePalette = useMemo(
    () => [
      colors.accent,
      colors.success,
      colors.warning,
      colors.danger,
      '#8b5cf6',
      '#ec4899',
      '#06b6d4',
      '#f97316',
    ],
    [colors.accent, colors.danger, colors.success, colors.warning]
  );

  const statusPieData = useMemo(
    () =>
      statusEntries.map(([label, value], idx) => ({
        label,
        value,
        color: piePalette[idx % piePalette.length],
      })),
    [piePalette, statusEntries]
  );

  const typePieData = useMemo(
    () =>
      typeEntries.map(([label, value], idx) => ({
        label,
        value,
        color: piePalette[idx % piePalette.length],
      })),
    [piePalette, typeEntries]
  );

  const renderPieCard = (
    chartKey: 'status' | 'type',
    title: string,
    slices: Array<{ label: string; value: number; color: string }>
  ) => {
    const total = slices.reduce((acc, s) => acc + s.value, 0);
    const size = effectiveIsWide ? 170 : 96;
    const cx = size / 2;
    const cy = size / 2;
    const r = effectiveIsWide ? 74 : 42;
    const innerR = effectiveIsWide ? 32 : 18;
    let currentAngle = -Math.PI / 2;
    const activeSlice = hoveredPieSlice?.chart === chartKey ? hoveredPieSlice : null;

    const getSliceProps = (slice: { label: string; value: number }) => {
      const pct = ((slice.value / total) * 100).toFixed(1).replace(/\.0$/, '');
      const payload = {
        chart: chartKey,
        label: slice.label,
        pct,
        count: slice.value,
      };
      const webHoverProps =
        Platform.OS === 'web'
          ? ({
              onMouseEnter: () => setHoveredPieSlice(payload),
            } as Record<string, unknown>)
          : {};
      return {
        onPress: () =>
          setHoveredPieSlice((prev) =>
            prev && prev.chart === chartKey && prev.label === slice.label ? null : payload
          ),
        ...webHoverProps,
      };
    };

    const pieWrapWebProps =
      Platform.OS === 'web'
        ? ({
            onMouseLeave: () =>
              setHoveredPieSlice((prev) => (prev?.chart === chartKey ? null : prev)),
          } as Record<string, unknown>)
        : {};

    return (
      <View
        style={[
          styles.sectionBox,
          styles.pieCard,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        {total === 0 ? (
          <Text style={[styles.emptyDayText, { color: colors.textMuted }]}>Sem dados</Text>
        ) : (
          <View style={styles.pieContent} {...pieWrapWebProps}>
            <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
              {slices.length === 1 ? (
                <Circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={slices[0].color}
                  {...getSliceProps(slices[0])}
                />
              ) : (
                slices.map((slice) => {
                  const angle = (slice.value / total) * Math.PI * 2;
                  const startAngle = currentAngle;
                  const endAngle = startAngle + angle;
                  currentAngle = endAngle;
                  const x1 = cx + r * Math.cos(startAngle);
                  const y1 = cy + r * Math.sin(startAngle);
                  const x2 = cx + r * Math.cos(endAngle);
                  const y2 = cy + r * Math.sin(endAngle);
                  const largeArc = angle > Math.PI ? 1 : 0;
                  const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                  return (
                    <Path
                      key={slice.label}
                      d={d}
                      fill={slice.color}
                      {...getSliceProps(slice)}
                    />
                  );
                })
              )}
              <Circle cx={cx} cy={cy} r={innerR} fill={colors.surfaceAlt} />
            </Svg>
            {activeSlice ? (
              <View
                style={[
                  styles.pieTooltip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.pieTooltipText, { color: colors.text }]} numberOfLines={1}>
                  {`${activeSlice.label}: ${activeSlice.pct}% (${activeSlice.count})`}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </View>
    );
  };

  const renderFilterRow = (
    label: string,
    options: string[],
    selectedValue: string,
    onSelect: (val: string) => void,
    wrap = false
  ) => {
    if (options.length === 0) return null;
    const chipsContent = (
      <>
        <TouchableOpacity
          onPress={() => onSelect('')}
          accessibilityLabel={`Filtrar ${label}: Todos`}
          style={[
            styles.chip,
            {
              backgroundColor: selectedValue === '' ? colors.accent : colors.surfaceAlt,
              borderColor: selectedValue === '' ? colors.accent : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.chipText,
              { color: selectedValue === '' ? colors.accentText : colors.text },
            ]}
          >
            Todos
          </Text>
        </TouchableOpacity>
        {options.map((opt) => {
          const active = selectedValue.toLowerCase() === opt.toLowerCase();
          return (
            <TouchableOpacity
              key={opt}
              onPress={() => onSelect(active ? '' : opt)}
              accessibilityLabel={`Filtrar ${label}: ${opt}`}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.accent : colors.surfaceAlt,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? colors.accentText : colors.text },
                ]}
              >
                {opt}
              </Text>
            </TouchableOpacity>
          );
        })}
      </>
    );

    return (
      <View style={styles.statsFilterGroup}>
        <Text style={[styles.statsFilterLabel, { color: colors.textMuted }]}>{label}</Text>
        {wrap ? (
          <View style={[styles.statsFilterChips, styles.statsFilterChipsWrap]}>{chipsContent}</View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statsFilterChips}
          >
            {chipsContent}
          </ScrollView>
        )}
      </View>
    );
  };

  return (
    <ModalShell visible={visible} onClose={onClose} title="Estatísticas" colors={colors}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {(availableSites.length > 0 || availableTypes.length > 0 || availableGenres.length > 0) ? (
          <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            {renderFilterRow('Site', availableSites, filterSite, setFilterSite)}
            {renderFilterRow('Tipo', availableTypes, filterType, setFilterType)}
            {renderFilterRow('Gênero', availableGenres, filterGenre, setFilterGenre, true)}
          </View>
        ) : null}

        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.accent }]}>{stats.total}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Obras</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.text }]}>{stats.totalChapters}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Capítulos</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.warning }]}>{stats.favorites}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Favoritos</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.success }]}>{stats.streakDays}d</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Sequência</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.text }]}>{stats.chaptersThisWeek}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Últimos 7d</Text>
          </View>
          <View style={[styles.kpiCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <Text style={[styles.kpiValue, { color: colors.text }]}>{stats.chaptersThisMonth}</Text>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>Últimos 30d</Text>
          </View>
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Atividade (Últimos 14 dias)
          </Text>
          <View style={styles.barChart}>
            {stats.dailyActivity.map((day) => {
              const heightPct = day.count > 0 ? Math.max(8, Math.round((day.count / maxDaily) * 100)) : 4;
              return (
                <View key={day.date} style={styles.barCol}>
                  <Text style={[styles.barCount, { color: colors.textMuted }]}>
                    {day.count > 0 ? day.count : ''}
                  </Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${heightPct}%`,
                          backgroundColor: day.count > 0 ? colors.accent : colors.border,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLabel, { color: colors.textMuted }]} numberOfLines={1}>
                    {day.label.slice(0, 2)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.pieRow}>
          {renderPieCard('status', 'Por Status', statusPieData)}
          {renderPieCard('type', 'Por Tipo', typePieData)}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Por Gênero</Text>
          {genreEntries.length === 0 ? (
            <Text style={[styles.emptyDayText, { color: colors.textMuted }]}>Sem dados</Text>
          ) : (
            <View
              {...(Platform.OS === 'web'
                ? ({
                    onWheel: (e: any) => {
                      const dy = e?.nativeEvent?.deltaY ?? e?.deltaY ?? 0;
                      const dx = e?.nativeEvent?.deltaX ?? e?.deltaX ?? 0;
                      const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
                      if (delta !== 0 && genreScrollRef.current) {
                        e.preventDefault?.();
                        const nextX = Math.max(0, genreScrollX.current + delta);
                        genreScrollX.current = nextX;
                        genreScrollRef.current.scrollTo({ x: nextX, animated: false });
                      }
                    },
                    onMouseDown: (e: any) => {
                      const clientX = e?.nativeEvent?.clientX ?? e?.clientX ?? 0;
                      genreDragRef.current = {
                        active: true,
                        startX: clientX,
                        scrollLeft: genreScrollX.current,
                      };
                    },
                    onMouseMove: (e: any) => {
                      if (!genreDragRef.current.active || !genreScrollRef.current) return;
                      const clientX = e?.nativeEvent?.clientX ?? e?.clientX ?? 0;
                      const dx = clientX - genreDragRef.current.startX;
                      const nextX = Math.max(0, genreDragRef.current.scrollLeft - dx);
                      genreScrollX.current = nextX;
                      genreScrollRef.current.scrollTo({ x: nextX, animated: false });
                    },
                    onMouseUp: () => {
                      genreDragRef.current.active = false;
                    },
                    onMouseLeave: () => {
                      genreDragRef.current.active = false;
                    },
                  } as Record<string, unknown>)
                : {})}
            >
              <ScrollView
                ref={genreScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onScroll={(e) => {
                  genreScrollX.current = e.nativeEvent.contentOffset.x;
                }}
                contentContainerStyle={styles.genreBarChart}
              >
                {genreEntries.map(([name, info]) => {
                  const heightPct =
                    info.count > 0 ? Math.max(8, Math.round((info.count / maxGenreCount) * 100)) : 4;
                  return (
                    <View key={name} style={styles.genreBarCol}>
                      <Text style={[styles.barCount, { color: colors.textMuted }]}>
                        {info.count > 0 ? info.count : ''}
                      </Text>
                      <View style={styles.genreBarTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${heightPct}%`,
                              backgroundColor: colors.warning,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barLabel, { color: colors.textMuted }]} numberOfLines={1}>
                        {name}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          )}
        </View>
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 5. HistoryModal
// ============================================================================

export interface HistoryModalProps {
  visible: boolean;
  onClose: () => void;
  readings: Reading[];
  initialQuery?: string;
  onOpenUrl?: (url: string) => void;
  colors: ThemeColors;
}

export function HistoryModal({
  visible,
  onClose,
  readings,
  initialQuery = '',
  onOpenUrl,
  colors,
}: HistoryModalProps) {
  const [query, setQuery] = useState(initialQuery);

  useEffect(() => {
    if (visible) {
      setQuery(initialQuery || '');
    }
  }, [visible, initialQuery]);

  const entries = useMemo(() => {
    const all: Array<{
      key: string;
      readingTitle: string;
      chapter: string;
      url: string;
      readAt: number;
    }> = [];

    for (const r of readings) {
      const hist = Array.isArray(r.history) ? r.history : [];
      hist.forEach((h, idx) => {
        all.push({
          key: `${r.id}_${h.readAt}_${h.chapter}_${idx}`,
          readingTitle: r.title || 'Sem título',
          chapter: String(h.chapter || ''),
          url: h.url || r.url || '',
          readAt: Number(h.readAt) || 0,
        });
      });
    }

    all.sort((a, b) => b.readAt - a.readAt);

    const normQ = normalizeText(query);
    if (!normQ) return all;
    return all.filter(
      (item) =>
        normalizeText(item.readingTitle).includes(normQ) ||
        normalizeText(item.chapter).includes(normQ)
    );
  }, [readings, query]);

  return (
    <ModalShell visible={visible} onClose={onClose} title="Histórico de Leitura" colors={colors}>
      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar por título ou capítulo..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {entries.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Nenhum registro de histórico encontrado.
            </Text>
          </View>
        ) : (
          entries.map((entry) => (
            <View
              key={entry.key}
              style={[
                styles.card,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <View style={styles.notifContent}>
                <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                  {entry.readingTitle}
                </Text>
                <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                  Capítulo {entry.chapter}
                  {entry.readAt ? ` · ${formatDateTime(entry.readAt)}` : ''}
                </Text>
              </View>
              {entry.url ? (
                <TouchableOpacity
                  onPress={() => openExternalUrl(entry.url, onOpenUrl)}
                  accessibilityLabel={`Abrir ${entry.readingTitle} capítulo ${entry.chapter}`}
                  style={[styles.linkBtn, { backgroundColor: colors.accent }]}
                >
                  <Text style={[styles.linkBtnText, { color: colors.accentText }]}>Abrir</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 6. SettingsModal
// ============================================================================

export interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  colors: ThemeColors;
  themeMode: ThemeMode;
  onToggleThemeMode: () => void;
  paletteKey: PaletteKey;
  onSelectPalette: (key: PaletteKey) => void;
  layoutPreset: LayoutPreset;
  onSelectLayoutPreset: (preset: LayoutPreset) => void;
  supabaseConfig: SupabaseConfig;
  onSaveSupabase: (url: string, anonKey: string) => void;
  session: SupabaseSession | null;
  syncing?: boolean;
  onSignInGoogle: () => void;
  onSyncNow: () => void;
  onPushOnly?: () => void;
  onPullOnly?: () => void;
  onSignOut: () => void;
  cloudConfig?: CloudConfig | null;
  cloudConnected?: boolean;
  cloudConnecting?: boolean;
  cloudPin?: string;
  onSelectCloudDestination?: (dest: CloudDestination) => void;
  onConnectCloud?: (
    dest: Exclude<CloudDestination, 'supabase'>,
    params: CloudConnectOptions
  ) => Promise<void> | void;
  onDisconnectCloud?: (dest: Exclude<CloudDestination, 'supabase'>) => Promise<void> | void;
  onToggleCloudEncrypt?: (enabled: boolean, pin: string) => Promise<boolean> | boolean;
  onSaveCloudPin?: (pin: string) => Promise<void> | void;
  autoDomains?: string[];
  onAddAutoDomain?: (domain: string) => Promise<void> | void;
  onRemoveAutoDomain?: (domain: string) => Promise<void> | void;
  siteRules?: Record<string, SiteRuleSnapshotEntry>;
  onRemoveSiteRule?: (host: string) => Promise<void> | void;
  onImportMalXml?: (xmlText: string) => Promise<string>;
  onImportAniList?: (username: string) => Promise<string>;
  autoBackups?: AutoBackupEntry[];
  onCreateBackup?: () => Promise<void> | void;
  onRestoreBackup?: (backup: AutoBackupEntry) => Promise<void> | void;
  onRefreshBackups?: () => Promise<void> | void;
  onFindDuplicates?: () => Reading[][];
  onMergeDuplicateGroup?: (group: Reading[]) => Promise<void> | void;
}

export function SettingsModal({
  visible,
  onClose,
  colors,
  themeMode,
  onToggleThemeMode,
  paletteKey,
  onSelectPalette,
  layoutPreset,
  onSelectLayoutPreset,
  supabaseConfig,
  onSaveSupabase,
  session,
  syncing = false,
  onSignInGoogle,
  onSyncNow,
  onPushOnly,
  onPullOnly,
  onSignOut,
  cloudConfig = null,
  cloudConnected = false,
  cloudConnecting = false,
  cloudPin = '',
  onSelectCloudDestination,
  onConnectCloud,
  onDisconnectCloud,
  onToggleCloudEncrypt,
  onSaveCloudPin,
  autoDomains = [],
  onAddAutoDomain,
  onRemoveAutoDomain,
  siteRules = {},
  onRemoveSiteRule,
  onImportMalXml,
  onImportAniList,
  autoBackups = [],
  onCreateBackup,
  onRestoreBackup,
  onRefreshBackups,
  onFindDuplicates,
  onMergeDuplicateGroup,
}: SettingsModalProps) {
  const [sbUrl, setSbUrl] = useState(supabaseConfig.url || '');
  const [sbKey, setSbKey] = useState(supabaseConfig.anonKey || '');
  const [savedMsg, setSavedMsg] = useState('');
  const [logsText, setLogsText] = useState('');
  const [newDomainInput, setNewDomainInput] = useState('');
  const [showMalPaste, setShowMalPaste] = useState(false);
  const [malXmlText, setMalXmlText] = useState('');
  const [aniListUser, setAniListUser] = useState('');
  const [importingMal, setImportingMal] = useState(false);
  const [importingAniList, setImportingAniList] = useState(false);
  const [importFeedback, setImportFeedback] = useState('');
  const [importError, setImportError] = useState('');
  const [duplicateGroups, setDuplicateGroups] = useState<Reading[][]>([]);
  const [dupChecked, setDupChecked] = useState(false);
  const [mergingDupIdx, setMergingDupIdx] = useState<number | null>(null);

  // File-cloud provider form states
  const activeDestination: CloudDestination = cloudConfig?.destination || 'supabase';
  const [oauthClientId, setOauthClientId] = useState('');
  const [oauthClientSecret, setOauthClientSecret] = useState('');
  const [showAdvancedCloud, setShowAdvancedCloud] = useState(false);
  const [davUrl, setDavUrl] = useState('');
  const [davUser, setDavUser] = useState('');
  const [davPass, setDavPass] = useState('');
  const [pinInput, setPinInput] = useState(cloudPin || '');
  const [cloudMsg, setCloudMsg] = useState('');
  const [cloudErr, setCloudErr] = useState('');

  const activeCloudAccountLabel = useMemo(() => {
    if (!cloudConfig || activeDestination === 'supabase') return '';
    if (activeDestination === 'webdav') {
      const w = cloudConfig.providers.webdav;
      return w?.connected ? w.username || w.url || '' : '';
    }
    const t = cloudConfig.providers[activeDestination]?.token;
    if (!t || !t.accessToken) return '';
    return t.accountEmail || t.accountName || '';
  }, [cloudConfig, activeDestination]);

  const refreshLogs = async () => {
    await loadAppLogs();
    setLogsText(getAppLogsText());
  };

  useEffect(() => {
    if (visible) {
      setSbUrl(supabaseConfig.url || '');
      setSbKey(supabaseConfig.anonKey || '');
      setSavedMsg('');
      setCloudMsg('');
      setCloudErr('');
      setPinInput(cloudPin || '');
      setImportFeedback('');
      setImportError('');
      setDuplicateGroups([]);
      setDupChecked(false);
      void refreshLogs();
      void onRefreshBackups?.();
    }
  }, [visible, supabaseConfig, cloudPin]);

  useEffect(() => {
    if (!visible || !cloudConfig) return;
    if (
      activeDestination === 'google' ||
      activeDestination === 'onedrive' ||
      activeDestination === 'dropbox'
    ) {
      const p = cloudConfig.providers[activeDestination];
      setOauthClientId(p?.clientId || '');
      setOauthClientSecret(p?.clientSecret || '');
    } else if (activeDestination === 'webdav') {
      const w = cloudConfig.providers.webdav;
      setDavUrl(w?.url || '');
      setDavUser(w?.username || '');
      setDavPass(w?.password || '');
    }
    setShowAdvancedCloud(false);
    setCloudMsg('');
    setCloudErr('');
  }, [visible, activeDestination, cloudConfig]);

  const handleSaveSupabase = () => {
    onSaveSupabase(sbUrl.trim(), sbKey.trim());
    setSavedMsg('Configuração Supabase salva.');
  };

  const handleConnectActiveProvider = async (switchAccount = false) => {
    if (!onConnectCloud || activeDestination === 'supabase') return;
    setCloudErr('');
    setCloudMsg('');
    if (activeDestination === 'webdav') {
      if (!davUrl.trim() || !davUser.trim() || !davPass.trim()) {
        setCloudErr('Preencha URL, usuário e senha de aplicativo do WebDAV.');
        return;
      }
      await onConnectCloud('webdav', {
        url: davUrl.trim(),
        username: davUser.trim(),
        password: davPass,
      });
      return;
    }
    const effectiveId = resolveEffectiveClientId(activeDestination, oauthClientId);
    if (!effectiveId) {
      setShowAdvancedCloud(true);
      setCloudErr(
        `Client ID padrão do ${PROVIDER_LABELS[activeDestination]} não configurado. Informe um Client ID em Configuração avançada.`
      );
      return;
    }
    const loginHint =
      !switchAccount && (activeDestination === 'google' || activeDestination === 'onedrive')
        ? session?.user?.email || ''
        : '';
    await onConnectCloud(activeDestination, {
      clientId: oauthClientId.trim(),
      clientSecret: oauthClientSecret.trim(),
      loginHint,
      switchAccount,
    });
  };

  const handleToggleEncrypt = async (nextVal: boolean) => {
    setCloudErr('');
    setCloudMsg('');
    const cleanPin = pinInput.trim();
    if (nextVal && !cleanPin) {
      setCloudErr('Defina um PIN abaixo antes de ativar a criptografia AES-GCM.');
      return;
    }
    if (onToggleCloudEncrypt) {
      const ok = await onToggleCloudEncrypt(nextVal, cleanPin);
      if (ok) {
        setCloudMsg(
          nextVal
            ? 'Criptografia AES-GCM ativada para o arquivo na nuvem.'
            : 'Criptografia desativada (arquivo apenas compactado em gzip).'
        );
      }
    }
  };

  const handleSavePinPress = async () => {
    setCloudErr('');
    setCloudMsg('');
    if (onSaveCloudPin) {
      await onSaveCloudPin(pinInput.trim());
      setCloudMsg(pinInput.trim() ? 'PIN salvo neste dispositivo.' : 'PIN removido.');
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      color: colors.text,
    },
  ];

  return (
    <ModalShell visible={visible} onClose={onClose} title="Configurações" colors={colors}>
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={styles.sectionTitleRow}>
            <AppIcon name="grid" size={16} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Layout / Estilo Visual</Text>
          </View>
          <View style={styles.presetList}>
            {LAYOUT_PRESETS.map((preset) => {
              const active = layoutPreset === preset.key;
              const presetIconName: AppIconName =
                preset.key === 'modern'
                  ? 'sparkles'
                  : preset.key === 'compact'
                  ? 'bars3'
                  : 'grid';
              return (
                <TouchableOpacity
                  key={preset.key}
                  onPress={() => onSelectLayoutPreset(preset.key)}
                  accessibilityLabel={`Selecionar layout: ${preset.label}`}
                  style={[
                    styles.presetCard,
                    {
                      backgroundColor: active ? colors.accent + '18' : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <View style={styles.presetIconWrap}>
                    <AppIcon
                      name={presetIconName}
                      size={18}
                      color={active ? colors.accent : colors.textMuted}
                    />
                  </View>
                  <View style={styles.presetTextWrap}>
                    <Text style={[styles.presetTitle, { color: active ? colors.accent : colors.text }]}>
                      {preset.label}
                    </Text>
                    <Text style={[styles.presetDesc, { color: colors.textMuted }]}>
                      {preset.desc}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={styles.sectionTitleRow}>
            <AppIcon name="palette" size={16} color={colors.accent} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Aparência</Text>
          </View>

          <View style={styles.themeToggleRow}>
            <Text style={[styles.labelInline, { color: colors.text }]}>Modo do Tema</Text>
            <TouchableOpacity
              onPress={onToggleThemeMode}
              accessibilityLabel="Alternar tema claro/escuro"
              style={[
                styles.themeBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppIcon
                  name={themeMode === 'dark' ? 'moon' : 'sun'}
                  size={15}
                  color={colors.text}
                />
                <Text style={[styles.themeBtnText, { color: colors.text }]}>
                  {themeMode === 'dark' ? 'Escuro' : 'Claro'}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 12 }]}>Paleta de Cores</Text>
          <View style={styles.chipsWrap}>
            {(Object.keys(PALETTES) as PaletteKey[]).map((key) => {
              const pal = PALETTES[key];
              const active = paletteKey === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => onSelectPalette(key)}
                  accessibilityLabel={`Selecionar paleta: ${pal.name}`}
                  style={[
                    styles.paletteChip,
                    {
                      backgroundColor: active ? pal.accent + '22' : colors.surface,
                      borderColor: active ? pal.accent : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: pal.accent }]} />
                  <Text style={[styles.chipText, { color: colors.text }]}>{pal.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Conta e Sincronização</Text>

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 2 }]}>
            Destino da Nuvem
          </Text>
          <View style={[styles.chipsWrap, { marginBottom: 10 }]}>
            {CLOUD_DESTINATIONS.map((dest) => {
              const active = activeDestination === dest;
              return (
                <TouchableOpacity
                  key={dest}
                  onPress={() => onSelectCloudDestination?.(dest)}
                  accessibilityLabel={`Selecionar destino: ${PROVIDER_LABELS[dest]}`}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.accent : colors.surface,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? colors.accentText : colors.text },
                    ]}
                  >
                    {PROVIDER_LABELS[dest]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeDestination === 'supabase' ? (
            session ? (
              <>
                <Text style={[styles.helperText, { color: colors.textMuted, marginBottom: 10 }]}>
                  Conectado como: {session.user?.email || session.user?.id || 'Usuário'}
                </Text>
                <View style={styles.syncBtnsRow}>
                  <TouchableOpacity
                    onPress={onSyncNow}
                    disabled={syncing}
                    accessibilityLabel="Sincronizar agora"
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: colors.accent, opacity: syncing ? 0.6 : 1 },
                    ]}
                  >
                    {syncing ? (
                      <ActivityIndicator size="small" color={colors.accentText} />
                    ) : (
                      <Text style={[styles.btnText, { color: colors.accentText }]}>
                        Sincronizar Agora
                      </Text>
                    )}
                  </TouchableOpacity>
                  {onPushOnly && (
                    <TouchableOpacity
                      onPress={onPushOnly}
                      disabled={syncing}
                      accessibilityLabel="Enviar dados para nuvem"
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border, opacity: syncing ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]}>Enviar ↑</Text>
                    </TouchableOpacity>
                  )}
                  {onPullOnly && (
                    <TouchableOpacity
                      onPress={onPullOnly}
                      disabled={syncing}
                      accessibilityLabel="Receber dados da nuvem"
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border, opacity: syncing ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]}>Receber ↓</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={onSignOut}
                    accessibilityLabel="Sair da conta"
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surface, borderColor: colors.danger },
                    ]}
                  >
                    <Text style={[styles.btnText, { color: colors.danger }]}>Sair</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <TouchableOpacity
                onPress={onSignInGoogle}
                accessibilityLabel="Entrar com Google"
                style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.btnText, { color: colors.accentText }]}>
                  Entrar com Google
                </Text>
              </TouchableOpacity>
            )
          ) : (
            <View style={{ gap: 8 }}>
              <Text
                style={[
                  styles.helperText,
                  { color: cloudConnected ? colors.success : colors.textMuted, marginTop: 0 },
                ]}
              >
                Status ({PROVIDER_LABELS[activeDestination]}):{' '}
                {cloudConnected
                  ? activeCloudAccountLabel
                    ? `Conectado • ${activeCloudAccountLabel}`
                    : 'Conectado'
                  : 'Desconectado'}
              </Text>

              {activeDestination === 'webdav' ? (
                <>
                  <Text style={[styles.label, { color: colors.textMuted }]}>URL WebDAV</Text>
                  <TextInput
                    value={davUrl}
                    onChangeText={setDavUrl}
                    placeholder="https://cloud.exemplo.com/remote.php/dav/files/usuario"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    keyboardType="url"
                    style={inputStyle}
                  />

                  <Text style={[styles.label, { color: colors.textMuted }]}>Usuário</Text>
                  <TextInput
                    value={davUser}
                    onChangeText={setDavUser}
                    placeholder="usuario"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    style={inputStyle}
                  />

                  <Text style={[styles.label, { color: colors.textMuted }]}>
                    Senha de aplicativo
                  </Text>
                  <TextInput
                    value={davPass}
                    onChangeText={setDavPass}
                    placeholder="••••••••••••"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                    secureTextEntry
                    style={inputStyle}
                  />
                </>
              ) : (
                <>
                  <TouchableOpacity
                    onPress={() => setShowAdvancedCloud((prev) => !prev)}
                    accessibilityLabel="Alternar configuração avançada do provedor"
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surface,
                    }}
                  >
                    <Text style={[styles.labelInline, { color: colors.textMuted, fontSize: 12 }]}>
                      Configuração avançada (Client Secret)
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '700' }}>
                      {showAdvancedCloud ? '▲' : '▼'}
                    </Text>
                  </TouchableOpacity>

                  {showAdvancedCloud && (
                    <View style={{ gap: 6, paddingTop: 4 }}>
                      <Text style={[styles.label, { color: colors.textMuted }]}>
                        Client Secret (opcional)
                      </Text>
                      <TextInput
                        value={oauthClientSecret}
                        onChangeText={setOauthClientSecret}
                        placeholder="Opcional (PKCE não exige)"
                        placeholderTextColor={colors.textMuted}
                        autoCapitalize="none"
                        secureTextEntry
                        style={inputStyle}
                      />

                      <Text style={[styles.label, { color: colors.textMuted }]}>
                        Redirect URI deste dispositivo
                      </Text>
                      <Text
                        selectable
                        style={[
                          styles.helperText,
                          {
                            color: colors.text,
                            backgroundColor: colors.surface,
                            padding: 8,
                            borderRadius: 6,
                            marginTop: 0,
                          },
                        ]}
                      >
                        {getCloudRedirectUri()}
                      </Text>
                    </View>
                  )}
                </>
              )}

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 8,
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.labelInline, { color: colors.text, fontSize: 13 }]}>
                    Criptografar arquivo com PIN (AES-GCM)
                  </Text>
                  <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 2 }]}>
                    Opcional. Protege o arquivo library.ctpack com seu PIN.
                  </Text>
                </View>
                <Switch
                  value={Boolean(cloudConfig?.encryptWithPin)}
                  onValueChange={(v) => void handleToggleEncrypt(v)}
                  trackColor={{ false: colors.border, true: colors.accent }}
                />
              </View>

              <Text style={[styles.label, { color: colors.textMuted, marginTop: 8 }]}>
                Segurança (PIN)
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  value={pinInput}
                  onChangeText={setPinInput}
                  placeholder="PIN para criptografia (AES-GCM)"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  secureTextEntry
                  style={[...inputStyle, styles.flex1]}
                />
                <TouchableOpacity
                  onPress={() => void handleSavePinPress()}
                  accessibilityLabel="Salvar PIN"
                  style={[
                    styles.secondaryBtn,
                    {
                      flex: 0,
                      paddingHorizontal: 14,
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.btnText, { color: colors.text, fontSize: 12 }]}>
                    Salvar PIN
                  </Text>
                </TouchableOpacity>
              </View>

              {cloudErr ? (
                <Text style={[styles.helperText, { color: colors.danger, marginTop: 2 }]}>
                  {cloudErr}
                </Text>
              ) : null}
              {cloudMsg ? (
                <Text style={[styles.helperText, { color: colors.success, marginTop: 2 }]}>
                  {cloudMsg}
                </Text>
              ) : null}

              <View style={[styles.syncBtnsRow, { marginTop: 6 }]}>
                <TouchableOpacity
                  onPress={() => void handleConnectActiveProvider(false)}
                  disabled={cloudConnecting}
                  accessibilityLabel={`Conectar ${PROVIDER_LABELS[activeDestination]}`}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: colors.accent, opacity: cloudConnecting ? 0.6 : 1 },
                  ]}
                >
                  {cloudConnecting ? (
                    <ActivityIndicator size="small" color={colors.accentText} />
                  ) : (
                    <Text style={[styles.btnText, { color: colors.accentText }]}>
                      {cloudConnected ? 'Reconectar' : 'Conectar'}
                    </Text>
                  )}
                </TouchableOpacity>
                {cloudConnected && activeDestination !== 'webdav' && (
                  <TouchableOpacity
                    onPress={() => void handleConnectActiveProvider(true)}
                    disabled={cloudConnecting}
                    accessibilityLabel={`Trocar conta ${PROVIDER_LABELS[activeDestination]}`}
                    style={[
                      styles.secondaryBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        opacity: cloudConnecting ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.btnText, { color: colors.text }]}>Trocar conta</Text>
                  </TouchableOpacity>
                )}
                {cloudConnected && (
                  <TouchableOpacity
                    onPress={() => void onDisconnectCloud?.(activeDestination)}
                    disabled={cloudConnecting}
                    accessibilityLabel={`Desconectar ${PROVIDER_LABELS[activeDestination]}`}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: colors.surface, borderColor: colors.danger },
                    ]}
                  >
                    <Text style={[styles.btnText, { color: colors.danger }]}>Desconectar</Text>
                  </TouchableOpacity>
                )}
              </View>

              {cloudConnected && (
                <View style={[styles.syncBtnsRow, { marginTop: 4 }]}>
                  <TouchableOpacity
                    onPress={onSyncNow}
                    disabled={syncing}
                    accessibilityLabel="Sincronizar agora"
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: colors.accent, opacity: syncing ? 0.6 : 1 },
                    ]}
                  >
                    {syncing ? (
                      <ActivityIndicator size="small" color={colors.accentText} />
                    ) : (
                      <Text style={[styles.btnText, { color: colors.accentText }]}>
                        Sincronizar Agora
                      </Text>
                    )}
                  </TouchableOpacity>
                  {onPushOnly && (
                    <TouchableOpacity
                      onPress={onPushOnly}
                      disabled={syncing}
                      accessibilityLabel="Enviar dados para nuvem"
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border, opacity: syncing ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]}>Enviar ↑</Text>
                    </TouchableOpacity>
                  )}
                  {onPullOnly && (
                    <TouchableOpacity
                      onPress={onPullOnly}
                      disabled={syncing}
                      accessibilityLabel="Receber dados da nuvem"
                      style={[
                        styles.secondaryBtn,
                        { backgroundColor: colors.surface, borderColor: colors.border, opacity: syncing ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={[styles.btnText, { color: colors.text }]}>Receber ↓</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          )}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Domínios com gravação automática ({autoDomains.length})
          </Text>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
            Domínios onde capítulos lidos são registrados automaticamente.
          </Text>
          <View style={styles.altTitleAddRow}>
            <TextInput
              value={newDomainInput}
              onChangeText={setNewDomainInput}
              onSubmitEditing={() => {
                const clean = newDomainInput.trim();
                if (!clean || !onAddAutoDomain) return;
                void onAddAutoDomain(clean);
                setNewDomainInput('');
              }}
              placeholder="Ex: mangadex.org"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={[...inputStyle, styles.flex1]}
            />
            <TouchableOpacity
              onPress={() => {
                const clean = newDomainInput.trim();
                if (!clean || !onAddAutoDomain) return;
                void onAddAutoDomain(clean);
                setNewDomainInput('');
              }}
              disabled={!newDomainInput.trim()}
              accessibilityLabel="Adicionar domínio automático"
              style={[
                styles.altTitleAddBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: newDomainInput.trim() ? 1 : 0.45,
                },
              ]}
            >
              <AppIcon name="plus" size={16} color={colors.accentText} />
            </TouchableOpacity>
          </View>
          {autoDomains.length === 0 ? (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhum domínio automático cadastrado.
            </Text>
          ) : (
            <View style={styles.altTitlesList}>
              {autoDomains.map((dom) => (
                <View
                  key={dom}
                  style={[
                    styles.settingsRowItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.settingsRowTitle, { color: colors.text }]} numberOfLines={1}>
                    {dom}
                  </Text>
                  <TouchableOpacity
                    onPress={() => void onRemoveAutoDomain?.(dom)}
                    accessibilityLabel={`Remover domínio ${dom}`}
                    style={[
                      styles.altTitleRemoveBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="close" size={12} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Regras de URL aprendidas ({Object.keys(siteRules).length})
          </Text>
          <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
            Padrões detectados automaticamente ao salvar leituras com número de capítulo.
          </Text>
          {Object.keys(siteRules).length === 0 ? (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhuma regra aprendida ainda.
            </Text>
          ) : (
            <View style={styles.altTitlesList}>
              {Object.entries(siteRules).map(([host, rule]) => (
                <View
                  key={host}
                  style={[
                    styles.settingsRowItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.settingsRowTitle, { color: colors.text }]} numberOfLines={1}>
                      {host} → {rule.template}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => void onRemoveSiteRule?.(host)}
                    accessibilityLabel={`Remover regra de ${host}`}
                    style={[
                      styles.altTitleRemoveBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <AppIcon name="close" size={12} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Importar MAL / AniList
          </Text>

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 2 }]}>
            MyAnimeList (Arquivo XML)
          </Text>
          <View style={styles.syncBtnsRow}>
            {Platform.OS === 'web' && typeof document !== 'undefined' ? (
              <TouchableOpacity
                disabled={importingMal}
                accessibilityLabel="Selecionar arquivo XML do MAL"
                onPress={() => {
                  if (!onImportMalXml || importingMal) return;
                  const input = document.createElement('input');
                  input.type = 'file';
                  input.accept = '.xml,text/xml,application/xml';
                  input.onchange = async () => {
                    const file = input.files?.[0];
                    if (!file) return;
                    setImportingMal(true);
                    setImportFeedback('');
                    setImportError('');
                    try {
                      const text = await file.text();
                      const msg = await onImportMalXml(text);
                      setImportFeedback(msg);
                    } catch (err) {
                      setImportError(err instanceof Error ? err.message : 'Falha ao importar XML do MAL.');
                    } finally {
                      setImportingMal(false);
                    }
                  };
                  input.click();
                }}
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: importingMal ? 0.6 : 1,
                  },
                ]}
              >
                {importingMal ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <Text style={[styles.btnText, { color: colors.text, fontSize: 13 }]}>
                    Escolher arquivo XML
                  </Text>
                )}
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={() => setShowMalPaste((prev) => !prev)}
              accessibilityLabel="Colar XML do MAL"
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.btnText, { color: colors.text, fontSize: 13 }]}>
                {showMalPaste ? 'Ocultar XML' : 'Colar XML do MAL'}
              </Text>
            </TouchableOpacity>
          </View>

          {showMalPaste ? (
            <View style={{ gap: 8, marginTop: 4 }}>
              <TextInput
                value={malXmlText}
                onChangeText={setMalXmlText}
                placeholder="Cole aqui o conteúdo exportado do MyAnimeList (.xml)..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={4}
                style={[...inputStyle, styles.textArea]}
              />
              <TouchableOpacity
                disabled={!malXmlText.trim() || importingMal}
                accessibilityLabel="Importar XML colado do MAL"
                onPress={async () => {
                  if (!onImportMalXml || !malXmlText.trim() || importingMal) return;
                  setImportingMal(true);
                  setImportFeedback('');
                  setImportError('');
                  try {
                    const msg = await onImportMalXml(malXmlText);
                    setImportFeedback(msg);
                    setMalXmlText('');
                  } catch (err) {
                    setImportError(err instanceof Error ? err.message : 'Falha ao importar XML do MAL.');
                  } finally {
                    setImportingMal(false);
                  }
                }}
                style={[
                  styles.primaryBtn,
                  {
                    backgroundColor: colors.accent,
                    opacity: !malXmlText.trim() || importingMal ? 0.5 : 1,
                  },
                ]}
              >
                {importingMal ? (
                  <ActivityIndicator size="small" color={colors.accentText} />
                ) : (
                  <Text style={[styles.btnText, { color: colors.accentText, fontSize: 13 }]}>
                    Importar XML do MAL
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}

          <Text style={[styles.label, { color: colors.textMuted, marginTop: 10 }]}>
            AniList (Usuário público)
          </Text>
          <View style={styles.altTitleAddRow}>
            <TextInput
              value={aniListUser}
              onChangeText={setAniListUser}
              placeholder="Nome de usuário do AniList"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={[...inputStyle, styles.flex1]}
            />
            <TouchableOpacity
              disabled={!aniListUser.trim() || importingAniList}
              accessibilityLabel="Importar do AniList"
              onPress={async () => {
                if (!onImportAniList || !aniListUser.trim() || importingAniList) return;
                setImportingAniList(true);
                setImportFeedback('');
                setImportError('');
                try {
                  const msg = await onImportAniList(aniListUser.trim());
                  setImportFeedback(msg);
                } catch (err) {
                  setImportError(err instanceof Error ? err.message : 'Falha ao importar do AniList.');
                } finally {
                  setImportingAniList(false);
                }
              }}
              style={[
                styles.relationAddBtn,
                {
                  backgroundColor: colors.accent,
                  opacity: !aniListUser.trim() || importingAniList ? 0.5 : 1,
                },
              ]}
            >
              {importingAniList ? (
                <ActivityIndicator size="small" color={colors.accentText} />
              ) : (
                <Text style={[styles.chipText, { color: colors.accentText }]}>Importar</Text>
              )}
            </TouchableOpacity>
          </View>

          {importFeedback ? (
            <Text style={[styles.helperText, { color: colors.success }]}>{importFeedback}</Text>
          ) : null}
          {importError ? (
            <Text style={[styles.helperText, { color: colors.danger }]}>{importError}</Text>
          ) : null}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Backups automáticos ({autoBackups.length}/5)
            </Text>
            <TouchableOpacity
              onPress={() => void onCreateBackup?.()}
              accessibilityLabel="Criar backup"
              style={[
                styles.headerActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.accent },
              ]}
            >
              <Text style={[styles.headerActionText, { color: colors.accent }]}>
                Criar backup
              </Text>
            </TouchableOpacity>
          </View>
          {autoBackups.length === 0 ? (
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Nenhum backup salvo neste dispositivo.
            </Text>
          ) : (
            <View style={styles.altTitlesList}>
              {autoBackups.map((bkp) => (
                <View
                  key={bkp.id}
                  style={[
                    styles.settingsRowItem,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.settingsRowTitle, { color: colors.text }]} numberOfLines={1}>
                      {bkp.reason} · {bkp.count} obra(s)
                    </Text>
                    <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 1 }]}>
                      {formatDateTime(bkp.createdAt)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => void onRestoreBackup?.(bkp)}
                    accessibilityLabel={`Restaurar backup ${formatDateTime(bkp.createdAt)}`}
                    style={[
                      styles.headerActionBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.headerActionText, { color: colors.accent }]}>
                      Restaurar
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Mesclar duplicatas
            </Text>
            <TouchableOpacity
              onPress={() => {
                const groups = onFindDuplicates ? onFindDuplicates() : [];
                setDuplicateGroups(groups);
                setDupChecked(true);
              }}
              accessibilityLabel="Buscar obras parecidas"
              style={[
                styles.headerActionBtn,
                { backgroundColor: colors.surface, borderColor: colors.accent },
              ]}
            >
              <Text style={[styles.headerActionText, { color: colors.accent }]}>
                Buscar obras parecidas
              </Text>
            </TouchableOpacity>
          </View>
          {dupChecked && duplicateGroups.length === 0 ? (
            <Text style={[styles.helperText, { color: colors.success, marginTop: 0 }]}>
              Nenhuma duplicata encontrada na sua biblioteca.
            </Text>
          ) : null}
          {duplicateGroups.length > 0 ? (
            <View style={styles.altTitlesList}>
              {duplicateGroups.map((group, idx) => (
                <View
                  key={group.map((g) => g.id).join('-')}
                  style={[
                    styles.dupGroupCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    {group.map((g) => (
                      <Text
                        key={g.id}
                        style={[styles.settingsRowTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        • {g.title} (Cap. {g.chapter || '0'}
                        {g.publisher ? ` · ${g.publisher}` : ''})
                      </Text>
                    ))}
                  </View>
                  <TouchableOpacity
                    disabled={mergingDupIdx === idx}
                    onPress={async () => {
                      if (!onMergeDuplicateGroup || mergingDupIdx === idx) return;
                      setMergingDupIdx(idx);
                      try {
                        await onMergeDuplicateGroup(group);
                        setDuplicateGroups((prev) => prev.filter((_, i) => i !== idx));
                      } finally {
                        setMergingDupIdx(null);
                      }
                    }}
                    accessibilityLabel="Mesclar grupo duplicado"
                    style={[
                      styles.headerActionBtn,
                      {
                        backgroundColor: colors.accent,
                        borderColor: colors.accent,
                        opacity: mergingDupIdx === idx ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.headerActionText, { color: colors.accentText }]}>
                      Mesclar
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={[styles.sectionBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              Logs de Diagnóstico
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TouchableOpacity
                accessibilityLabel="Copiar logs"
                onPress={async () => {
                  const text = logsText || getAppLogsText();
                  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                    try {
                      await navigator.clipboard.writeText(text);
                      setSavedMsg('Logs copiados para a área de transferência.');
                      return;
                    } catch {
                      // fallback below
                    }
                  }
                  await Share.share({ message: text });
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderColor: colors.accent,
                  backgroundColor: colors.surface,
                }}
              >
                <AppIcon name="clipboard" size={15} color={colors.accent} />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityLabel="Atualizar logs"
                onPress={() => void refreshLogs()}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <AppIcon name="refresh" size={15} color={colors.text} />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityLabel="Limpar logs"
                onPress={async () => {
                  await clearAppLogs();
                  setLogsText(getAppLogsText());
                }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                }}
              >
                <AppIcon name="trash" size={15} color={colors.danger} />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView
            style={{
              maxHeight: 180,
              marginTop: 8,
              backgroundColor: colors.surface,
              borderRadius: 6,
              padding: 8,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <Text selectable style={{ color: colors.textMuted, fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>
              {logsText || 'Nenhum log registrado ainda.'}
            </Text>
          </ScrollView>
        </View>
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 7. CoverRecoveryModal
// ============================================================================

export interface CoverRecoveryModalProps {
  visible: boolean;
  item?: Reading | null;
  colors: ThemeColors;
  onClose: () => void;
  onRetryReload?: (item: Reading) => void;
  onSaveNewCoverUrl?: (item: Reading, newUrl: string) => Promise<void> | void;
  formMode?: boolean;
  initialTitle?: string;
  initialCoverUrl?: string;
  sourceUrl?: string;
  onSaveFormCoverUrl?: (newUrl: string) => void;
  inline?: boolean;
}

export function CoverRecoveryModal({
  visible,
  item = null,
  colors,
  onClose,
  onRetryReload,
  onSaveNewCoverUrl,
  formMode = false,
  initialTitle = '',
  initialCoverUrl = '',
  sourceUrl = '',
  onSaveFormCoverUrl,
  inline = false,
}: CoverRecoveryModalProps) {
  const [altCoverUrl, setAltCoverUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [searchingCovers, setSearchingCovers] = useState(false);
  const [coverResults, setCoverResults] = useState<CoverSearchResult[]>([]);
  const [coverSearchError, setCoverSearchError] = useState('');

  const effectiveTitle = (formMode ? initialTitle : item?.title) || '';
  const effectiveSourceUrl = (formMode ? sourceUrl : item?.url) || '';

  useEffect(() => {
    if (!visible) return;
    setAltCoverUrl(formMode ? initialCoverUrl || '' : item?.coverUrl || '');
    setSaving(false);
    setSearchingCovers(false);
    setCoverResults([]);
    setCoverSearchError('');
  }, [visible, formMode, initialCoverUrl, item]);

  const handleSearchAlternativeCovers = async () => {
    const cleanTitle = effectiveTitle.trim();
    if (!cleanTitle) {
      setCoverSearchError('Informe o nome da obra antes de buscar capas.');
      return;
    }
    setSearchingCovers(true);
    setCoverSearchError('');
    try {
      const results = await fetchCoversByTitle(cleanTitle);
      setCoverResults(results);
      if (results.length === 0) {
        setCoverSearchError('Nenhuma capa alternativa encontrada para este título.');
      }
    } catch {
      setCoverSearchError('Erro ao buscar capas alternativas.');
    } finally {
      setSearchingCovers(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
  ];

  const trimmedUrl = altCoverUrl.trim();
  const canSave = formMode ? !saving : Boolean(item && trimmedUrl && !saving);

  return (
    <ModalShell
      visible={visible}
      onClose={onClose}
      inline={inline}
      title={formMode ? 'Editar Capa' : 'Recuperar Capa'}
      colors={colors}
    >
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        {effectiveTitle ? (
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{effectiveTitle}</Text>
        ) : null}
        <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
          {formMode
            ? 'Informe a URL da capa manualmente ou busque capas alternativas nos provedores.'
            : 'A imagem de capa falhou ao carregar. Você pode tentar recarregar, informar uma URL ou buscar capas alternativas.'}
        </Text>

        <View
          style={[
            styles.coverModalPreviewCard,
            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
          ]}
        >
          <CoverPreviewThumb
            coverUrl={trimmedUrl}
            sourceUrl={effectiveSourceUrl}
            colors={colors}
            style={styles.coverModalPreviewImg}
            iconSize={28}
          />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted, marginTop: 0, marginBottom: 0 }]}>
              Pré-visualização
            </Text>
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]} numberOfLines={2}>
              {trimmedUrl || 'Nenhuma URL informada'}
            </Text>
            {!formMode && item && onRetryReload ? (
              <TouchableOpacity
                disabled={saving}
                accessibilityLabel="Tentar recarregar imagem"
                onPress={() => {
                  onRetryReload(item);
                  onClose();
                }}
                style={[
                  styles.coverRefreshBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    alignSelf: 'flex-start',
                    opacity: saving ? 0.6 : 1,
                  },
                ]}
              >
                <AppIcon name="refresh" size={14} color={colors.accent} />
                <Text style={[styles.coverRefreshText, { color: colors.text }]}>
                  Recarregar atual
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: 8 }]}>
          URL da Capa
        </Text>
        <TextInput
          value={altCoverUrl}
          onChangeText={setAltCoverUrl}
          placeholder="https://.../cover.jpg"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="url"
          style={inputStyle}
        />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
          <TouchableOpacity
            disabled={searchingCovers}
            accessibilityLabel="Buscar capas alternativas"
            onPress={() => void handleSearchAlternativeCovers()}
            style={[
              styles.secondaryBtn,
              {
                flexDirection: 'row',
                gap: 6,
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: searchingCovers ? 0.6 : 1,
              },
            ]}
          >
            {searchingCovers ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <AppIcon name="search" size={14} color={colors.accent} />
            )}
            <Text style={[styles.btnText, { color: colors.text, fontSize: 13 }]}>
              Buscar capas alternativas
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={!canSave}
            accessibilityLabel={formMode ? 'Aplicar capa' : 'Salvar nova capa'}
            onPress={async () => {
              if (!canSave) return;
              if (formMode) {
                onSaveFormCoverUrl?.(trimmedUrl);
                return;
              }
              if (!item || !onSaveNewCoverUrl) return;
              setSaving(true);
              try {
                await onSaveNewCoverUrl(item, trimmedUrl);
              } finally {
                setSaving(false);
              }
            }}
            style={[
              styles.primaryBtn,
              {
                backgroundColor: colors.accent,
                opacity: canSave ? 1 : 0.5,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.accentText} />
            ) : (
              <Text style={[styles.btnText, { color: colors.accentText, fontSize: 13 }]}>
                {formMode ? 'Aplicar Capa' : 'Salvar nova capa'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {coverSearchError ? (
          <Text style={[styles.helperText, { color: colors.textMuted }]}>{coverSearchError}</Text>
        ) : null}

        {coverResults.length > 0 ? (
          <View style={{ marginTop: 8, gap: 8 }}>
            <Text style={[styles.label, { color: colors.textMuted, marginTop: 0 }]}>
              Capas encontradas ({coverResults.length})
            </Text>
            <View style={styles.coverResultsGrid}>
              {coverResults.map((res) => {
                const selected = normalizeCoverUrl(trimmedUrl) === normalizeCoverUrl(res.coverUrl);
                return (
                  <TouchableOpacity
                    key={`${res.source}-${res.coverUrl}`}
                    activeOpacity={0.8}
                    onPress={() => setAltCoverUrl(res.coverUrl)}
                    accessibilityLabel={`Selecionar capa de ${res.source}`}
                    style={[
                      styles.coverResultCard,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: selected ? colors.accent : colors.border,
                        borderWidth: selected ? 2 : 1,
                      },
                    ]}
                  >
                    <CoverPreviewThumb
                      coverUrl={res.coverUrl}
                      sourceUrl={effectiveSourceUrl}
                      colors={colors}
                      style={styles.coverResultThumb}
                      iconSize={20}
                    />
                    <View
                      style={[
                        styles.coverResultBadge,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.altTitleBadgeText, { color: colors.accent }]} numberOfLines={1}>
                        {res.source}
                      </Text>
                    </View>
                    <Text
                      style={[styles.helperText, { color: colors.text, marginTop: 0 }]}
                      numberOfLines={2}
                    >
                      {res.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// 8. CloudLoginModal
// ============================================================================

export interface CloudLoginModalProps {
  visible: boolean;
  onClose: () => void;
  colors: ThemeColors;
  activeDestination: CloudDestination;
  connecting: boolean;
  onSelectCloudProvider: (provider: 'google' | 'onedrive' | 'dropbox') => void | Promise<void>;
  onSelectSupabase: () => void | Promise<void>;
  onOpenSettings: () => void;
}

const CLOUD_LOGIN_PROVIDERS: Array<{
  key: 'google' | 'onedrive' | 'dropbox';
  title: string;
  subtitle: string;
}> = [
  {
    key: 'google',
    title: 'Google Drive',
    subtitle: 'Sincronize usando sua conta Google',
  },
  {
    key: 'onedrive',
    title: 'OneDrive',
    subtitle: 'Sincronize usando sua conta Microsoft',
  },
  {
    key: 'dropbox',
    title: 'Dropbox',
    subtitle: 'Sincronize usando sua conta Dropbox',
  },
];

export function CloudLoginModal({
  visible,
  onClose,
  colors,
  activeDestination,
  connecting,
  onSelectCloudProvider,
  onSelectSupabase,
  onOpenSettings,
}: CloudLoginModalProps) {
  const [selectedProvider, setSelectedProvider] = useState<'google' | 'onedrive' | 'dropbox' | null>(null);

  useEffect(() => {
    if (!visible || !connecting) {
      setSelectedProvider(null);
    }
  }, [visible, connecting]);

  return (
    <ModalShell visible={visible} onClose={onClose} title="Entrar e Sincronizar" colors={colors}>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0, marginBottom: 6 }]}>
          Escolha o serviço de nuvem para fazer login e sincronizar sua biblioteca:
        </Text>

        <View style={styles.cloudLoginList}>
          {CLOUD_LOGIN_PROVIDERS.map((provider) => {
            const isActive = activeDestination === provider.key;
            const isThisConnecting = connecting && selectedProvider === provider.key;
            return (
              <TouchableOpacity
                key={provider.key}
                disabled={connecting}
                activeOpacity={0.85}
                accessibilityLabel={`Entrar com ${provider.title}`}
                onPress={() => {
                  setSelectedProvider(provider.key);
                  void onSelectCloudProvider(provider.key);
                }}
                style={[
                  styles.cloudLoginCard,
                  {
                    backgroundColor: colors.surfaceAlt,
                    borderColor: isActive ? colors.accent : colors.border,
                    opacity: connecting && !isThisConnecting ? 0.55 : 1,
                  },
                ]}
              >
                <View style={styles.cloudLoginCardBody}>
                  <View style={styles.cloudLoginTitleRow}>
                    <Text style={[styles.cloudLoginTitle, { color: colors.text }]}>
                      {provider.title}
                    </Text>
                    {isActive && (
                      <View
                        style={[
                          styles.cloudLoginActiveBadge,
                          { backgroundColor: colors.accent },
                        ]}
                      >
                        <Text
                          style={[
                            styles.cloudLoginActiveBadgeText,
                            { color: colors.accentText },
                          ]}
                        >
                          Ativo
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.cloudLoginSub, { color: colors.textMuted }]}>
                    {provider.subtitle}
                  </Text>
                </View>

                {isThisConnecting ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <AppIcon
                    name="chevronRight"
                    size={16}
                    color={isActive ? colors.accent : colors.textMuted}
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {connecting && (
          <View style={styles.cloudLoginLoadingRow}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={[styles.helperText, { color: colors.textMuted, marginTop: 0 }]}>
              Conectando...
            </Text>
          </View>
        )}

        <View style={[styles.cloudLoginFooter, { borderTopColor: colors.border }]}>
          <TouchableOpacity
            disabled={connecting}
            onPress={() => void onSelectSupabase()}
            accessibilityLabel="Entrar com Supabase"
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: connecting ? 0.55 : 1,
              },
            ]}
          >
            <Text style={[styles.cloudLoginFooterBtnText, { color: colors.text }]}>
              Entrar com Supabase
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            disabled={connecting}
            onPress={onOpenSettings}
            accessibilityLabel="Abrir Configurações"
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: connecting ? 0.55 : 1,
              },
            ]}
          >
            <Text style={[styles.cloudLoginFooterBtnText, { color: colors.textMuted }]}>
              Configurações
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </ModalShell>
  );
}

// ============================================================================
// Styles
// ============================================================================

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheet: {
    maxHeight: '90%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  headerActionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  body: {
    maxHeight: '100%',
  },
  bodyContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 4,
  },
  labelInline: {
    fontSize: 14,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 12,
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  textArea: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  metaBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 110,
    alignItems: 'center',
  },
  metaBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  altTitlesBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 8,
    gap: 8,
  },
  altTitlesList: {
    gap: 6,
  },
  altTitleRow: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 6,
  },
  altTitleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  altTitleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  altTitleBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  altTitleBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  altTitlePromoteBtn: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 'auto',
  },
  altTitlePromoteText: {
    fontSize: 11,
    fontWeight: '700',
  },
  altTitleRemoveBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  altTitleAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  altTitleAddBtn: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chapterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chapterInput: {
    flex: 1,
    textAlign: 'center',
    fontWeight: '700',
  },
  stepBtn: {
    width: 48,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: '100%',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  coverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  coverInput: {
    minWidth: 150,
  },
  coverPreview: {
    width: 42,
    height: 58,
    borderRadius: 6,
    borderWidth: 1,
  },
  coverRefreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  coverRefreshBtnIconOnly: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  coverRefreshText: {
    fontSize: 12,
    fontWeight: '600',
  },
  coverRecoveryBtn: {
    flexDirection: 'row',
    gap: 8,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  flex1: {
    flex: 1,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  starBtn: {
    paddingRight: 6,
    paddingVertical: 2,
  },
  footerBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  alertBox: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  notifContent: {
    flex: 1,
    gap: 2,
  },
  notifHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  cardSub: {
    fontSize: 12,
  },
  cardMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  notifActions: {
    flexDirection: 'row',
    gap: 6,
  },
  smallActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySection: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  dayHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  dayCount: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyDayText: {
    fontSize: 12,
  },
  scheduleItem: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 2,
  },
  scheduleTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  scheduleMeta: {
    fontSize: 11,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiCard: {
    width: '31%',
    flexGrow: 1,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  kpiLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  statsFilterGroup: {
    gap: 6,
  },
  statsFilterLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statsFilterChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statsFilterChipsWrap: {
    flexWrap: 'wrap',
  },
  sectionBox: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  pieRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pieCard: {
    flex: 1,
  },
  pieContent: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  pieTooltip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  pieTooltipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 110,
    paddingTop: 12,
    gap: 3,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
  },
  barCount: {
    fontSize: 9,
    height: 12,
  },
  barTrack: {
    flex: 1,
    width: '75%',
    justifyContent: 'flex-end',
  },
  genreBarChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 110,
    paddingTop: 12,
    gap: 10,
  },
  genreBarCol: {
    width: 48,
    alignItems: 'center',
    height: '100%',
  },
  genreBarTrack: {
    flex: 1,
    width: 20,
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    borderRadius: 3,
  },
  barLabel: {
    fontSize: 9,
    marginTop: 3,
  },
  breakdownRow: {
    gap: 4,
  },
  breakdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  breakdownName: {
    fontSize: 12,
    fontWeight: '600',
  },
  breakdownCount: {
    fontSize: 12,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  linkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  linkBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  themeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  themeBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  paletteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  swatch: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  syncBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetList: {
    gap: 8,
  },
  presetCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  presetIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetTextWrap: {
    flex: 1,
    gap: 2,
  },
  presetTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  presetDesc: {
    fontSize: 11,
  },
  cloudLoginList: {
    gap: 10,
    marginTop: 4,
  },
  cloudLoginCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  cloudLoginCardBody: {
    flex: 1,
    gap: 3,
  },
  cloudLoginTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cloudLoginTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  cloudLoginSub: {
    fontSize: 12,
  },
  cloudLoginActiveBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  cloudLoginActiveBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cloudLoginLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  cloudLoginFooter: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  cloudLoginFooterBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  inlineModalRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 999,
  },
  comboboxWrap: {
    position: 'relative',
    gap: 6,
  },
  comboboxInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  comboboxToggleBtn: {
    position: 'absolute',
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
  },
  comboboxBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  comboboxDropdown: {
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  comboboxListScroll: {
    maxHeight: 200,
  },
  comboboxListContent: {
    padding: 8,
    gap: 6,
  },
  comboboxOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  comboboxOptionMain: {
    flex: 1,
    gap: 4,
  },
  comboboxStickyFooter: {
    borderTopWidth: 1,
    padding: 8,
    gap: 6,
  },
  comboboxFooterLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  relationItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  relationAddBox: {
    gap: 6,
    marginTop: 2,
  },
  relationTypeToggle: {
    flexDirection: 'row',
    gap: 6,
  },
  relationAddBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverFooterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
  },
  coverFooterPreview: {
    width: 56,
    height: 78,
    borderRadius: 8,
    borderWidth: 1,
    flexShrink: 0,
  },
  coverFooterInfo: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  coverFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  coverEditPencilBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  notifToolbarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  notifToolbarBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  notifCardBlock: {
    flexDirection: 'column',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 11,
    borderWidth: 1,
    gap: 6,
  },
  notifTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  notifTopLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  notifCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifTextBlock: {
    width: '100%',
    gap: 2,
  },
  coverModalPreviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginTop: 4,
  },
  coverModalPreviewImg: {
    width: 68,
    height: 96,
    borderRadius: 8,
    borderWidth: 1,
    flexShrink: 0,
  },
  coverResultsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  coverResultCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 10,
    padding: 8,
    gap: 6,
    alignItems: 'center',
  },
  coverResultThumb: {
    width: 84,
    height: 116,
    borderRadius: 7,
    borderWidth: 1,
  },
  coverResultBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'center',
  },
  settingsRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  settingsRowTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  dupGroupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});
