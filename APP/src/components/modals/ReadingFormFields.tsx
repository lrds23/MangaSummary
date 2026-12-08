import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { READING_STATUSES, READING_TYPES, RELEASE_DAYS, RELEASE_SPECIAL_SCHEDULES, SITE_STATUSES } from '../../config';
import { formatReleaseSchedule, parseReleaseSchedule } from '../../helpers';
import type { ThemeColors } from '../../types';
import { AppIcon } from '../AppIcon';
import { styles } from './styles';

export function renderFormFieldsSection(ctx: any) {
  const {
    colors, inputStyle, chapter, setChapter, handleDecrementChapter, handleIncrementChapter,
    latestChapter, setLatestChapter, type, setType, setTypeTouched, status, setStatus,
    siteStatus, applySiteStatus, url, setUrl, author, setAuthor, publisher, setPublisher,
    genres, setGenres, tags, setTags, releaseDay, setReleaseDay,
    siteRating, setSiteRating, rating, setRating, notes, setNotes,
  } = ctx;
  return (
    <>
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
          {READING_TYPES.map((item: any) => {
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
          {READING_STATUSES.map((item: any) => {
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
          {SITE_STATUSES.map((item: any) => {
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

    </>
  );
}
