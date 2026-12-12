import { render, screen, within } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Screen } from './components';
import { theme } from './theme';

it.each([0, 36])('keeps top inset %s outside the scrolling content in a fixed viewport', async (top) => {
  await render(<SafeAreaInsetsContext.Provider value={{ top, bottom: 0, left: 0, right: 0 }}>
    <Screen><Text>Contenido</Text></Screen>
  </SafeAreaInsetsContext.Provider>);

  const viewport = screen.getByTestId('screen-viewport');

  const frame = StyleSheet.flatten(viewport.props.style);

  expect(frame.paddingTop).toBe(Math.max(top, theme.spacing.sm));
  expect(within(viewport).getByText('Contenido')).toBeTruthy();
});
