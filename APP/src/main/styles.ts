import { StyleSheet } from 'react-native';
import { appStylesA } from './styles-a';
import { appStylesB } from './styles-b';

export const styles = StyleSheet.create({
  ...appStylesA,
  ...appStylesB,
} as any);
