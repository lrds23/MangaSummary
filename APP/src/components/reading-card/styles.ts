import { StyleSheet } from 'react-native';
import { readingCardStylesA } from './styles-a';
import { readingCardStylesB } from './styles-b';

export const styles = StyleSheet.create({
  ...readingCardStylesA,
  ...readingCardStylesB,
} as any);
