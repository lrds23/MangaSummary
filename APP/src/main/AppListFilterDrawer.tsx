import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { READING_STATUSES, READING_TYPES, SITE_STATUSES } from '../config';
import { AppIcon } from '../components/AppIcon';
import { styles } from './styles';
import type { SortField } from './constants';

export function renderFilterDrawerExtra(ctx: any) {
  const {
    colors, filterFavorites, setFilterFavorites, filterToday, setFilterToday, filterStalled, setFilterStalled,
    filterType, setFilterType, filterStatus, setFilterStatus,
    filterSiteStatus, setFilterSiteStatus, availableTags, filterTag, setFilterTag,
    availableGenres, genreFilterSearch, setGenreFilterSearch, filteredGenres, filterGenre, setFilterGenre,
    availableAuthors, authorFilterSearch, setAuthorFilterSearch, filteredAuthors, filterAuthor, setFilterAuthor,
    activeFilterCount, clearAllFilters, sortField, setSortField, sortDirection, setSortDirection, renderChipGroup,
  } = ctx;

  return (
    <>
                      {/* Quick Filter Pills */}
                      {renderChipGroup(
                        <>
                          <TouchableOpacity
                            onPress={() => setFilterFavorites((v: boolean) => !v)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: filterFavorites ? colors.accent : colors.surfaceAlt,
                                borderColor: filterFavorites ? colors.accent : colors.border,
                              },
                            ]}
                          >
                            <AppIcon
                              name="star"
                              size={13}
                              color={filterFavorites ? colors.accentText : colors.text}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                { color: filterFavorites ? colors.accentText : colors.text },
                              ]}
                            >
                              Favoritos
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => setFilterToday((v: boolean) => !v)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: filterToday ? colors.accent : colors.surfaceAlt,
                                borderColor: filterToday ? colors.accent : colors.border,
                              },
                            ]}
                          >
                            <AppIcon
                              name="calendar"
                              size={13}
                              color={filterToday ? colors.accentText : colors.text}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                { color: filterToday ? colors.accentText : colors.text },
                              ]}
                            >
                              Hoje
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => setFilterStalled((v: boolean) => !v)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: filterStalled ? colors.accent : colors.surfaceAlt,
                                borderColor: filterStalled ? colors.accent : colors.border,
                              },
                            ]}
                          >
                            <AppIcon
                              name="clock"
                              size={13}
                              color={filterStalled ? colors.accentText : colors.text}
                            />
                            <Text
                              style={[
                                styles.chipText,
                                { color: filterStalled ? colors.accentText : colors.text },
                              ]}
                            >
                              Paradas
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}

                      {/* Type Filter */}
                      <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Tipo</Text>
                      {renderChipGroup(
                        READING_TYPES.map((t) => {
                          const active = filterType === t;
                          return (
                            <TouchableOpacity
                              key={t}
                              onPress={() => setFilterType(active ? '' : t)}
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
                                {t}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}

                      {/* Status Filter */}
                      <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Status</Text>
                      {renderChipGroup(
                        READING_STATUSES.map((st) => {
                          const active = filterStatus === st;
                          return (
                            <TouchableOpacity
                              key={st}
                              onPress={() => setFilterStatus(active ? '' : st)}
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
                                {st}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}

                      {/* Site Status Filter */}
                      <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Status no site</Text>
                      {renderChipGroup(
                        SITE_STATUSES.map((sst) => {
                          const active = filterSiteStatus === sst;
                          return (
                            <TouchableOpacity
                              key={sst}
                              onPress={() => setFilterSiteStatus(active ? '' : sst)}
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
                                {sst}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}

                      {/* Tag Filter */}
                      {availableTags.length > 0 && (
                        <>
                          <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Tags</Text>
                          {renderChipGroup(
                            availableTags.map((tag: string) => {
                              const active = filterTag === tag;
                              return (
                                <TouchableOpacity
                                  key={tag}
                                  onPress={() => setFilterTag(active ? '' : tag)}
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
                                    #{tag}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })
                          )}
                        </>
                      )}

                      {/* Genre Filter */}
                      {availableGenres.length > 0 && (
                        <>
                          <View style={styles.drawerHeaderRow}>
                            <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Gêneros</Text>
                            <TextInput
                              value={genreFilterSearch}
                              onChangeText={setGenreFilterSearch}
                              placeholder="Filtrar gênero..."
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.drawerSearchInput,
                                {
                                  backgroundColor: colors.surfaceAlt,
                                  borderColor: colors.border,
                                  color: colors.text,
                                },
                              ]}
                            />
                          </View>
                          {renderChipGroup(
                            filteredGenres.map((genre: string) => {
                              const active = filterGenre === genre;
                              return (
                                <TouchableOpacity
                                  key={genre}
                                  onPress={() => setFilterGenre(active ? '' : genre)}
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
                                    {genre}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })
                          )}
                        </>
                      )}

                      {/* Author Filter */}
                      {availableAuthors.length > 0 && (
                        <>
                          <View style={styles.drawerHeaderRow}>
                            <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Autor</Text>
                            <TextInput
                              value={authorFilterSearch}
                              onChangeText={setAuthorFilterSearch}
                              placeholder="Filtrar autor..."
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.drawerSearchInput,
                                {
                                  backgroundColor: colors.surfaceAlt,
                                  borderColor: colors.border,
                                  color: colors.text,
                                },
                              ]}
                            />
                          </View>
                          {renderChipGroup(
                            filteredAuthors.map((author: string) => {
                              const active =
                                filterAuthor.trim().toLowerCase() === author.trim().toLowerCase();
                              return (
                                <TouchableOpacity
                                  key={author}
                                  onPress={() => setFilterAuthor(active ? '' : author)}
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
                                    {author}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })
                          )}
                        </>
                      )}

                      {/* Sort + Direction */}
                      <View style={styles.sortRow}>
                        <Text style={[styles.drawerLabel, { color: colors.textMuted }]}>Ordenar</Text>
                        <TouchableOpacity
                          onPress={() => setSortDirection((d: any) => (d === 'desc' ? 'asc' : 'desc'))}
                          accessibilityLabel={sortDirection === 'desc' ? 'Ordem decrescente' : 'Ordem crescente'}
                          style={[
                            styles.chip,
                            { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: colors.text }]}>
                            {sortDirection === 'desc' ? '↓ Desc' : '↑ Asc'}
                          </Text>
                        </TouchableOpacity>
                        {activeFilterCount > 0 && (
                          <TouchableOpacity
                            onPress={clearAllFilters}
                            accessibilityLabel="Limpar todos os filtros"
                            style={[
                              styles.chip,
                              { backgroundColor: colors.surfaceAlt, borderColor: colors.danger },
                            ]}
                          >
                            <Text style={[styles.chipText, { color: colors.danger }]}>Limpar filtros</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      {renderChipGroup(
                        (
                          [
                            ['updatedAt', 'Recentes'],
                            ['title', 'Título'],
                            ['chapter', 'Capítulo'],
                            ['totalChapters', 'Total de capítulos'],
                            ['readChapters', 'Capítulos lidos'],
                            ['chaptersToRead', 'Capítulos para ler'],
                            ['rating', 'Nota'],
                            ['createdAt', 'Criação'],
                          ] as Array<[SortField, string]>
                        ).map(([field, label]) => {
                          const active = sortField === field;
                          return (
                            <TouchableOpacity
                              key={field}
                              onPress={() => setSortField(field)}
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
                                {label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })
                      )}
    </>
  );
}
