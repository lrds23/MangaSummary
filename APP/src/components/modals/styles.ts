import { StyleSheet } from 'react-native';
import { modalStylesA } from './styles-a';
import { modalStylesB } from './styles-b';
import { modalStylesC } from './styles-c';

export const styles = StyleSheet.create({
  ...modalStylesA,
  ...modalStylesB,
  ...modalStylesC,
} as any);
