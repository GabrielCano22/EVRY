const mockBodySetup = jest.fn();
const mockMediaSetup = jest.fn();
const mockImageSetup = jest.fn();

jest.mock('react-native-body-highlighter', () => {
  mockBodySetup();
  return { __esModule: true, default: () => null };
});
jest.mock('../catalog/ExercisePreview', () => {
  mockMediaSetup();
  return { ExercisePreview: () => null };
});

jest.mock('expo-image', () => {
  mockImageSetup();
  return { Image: () => null };
});

it('does not initialize optional body graphics or exercise media when opening Train', () => {
  jest.isolateModules(() => {
    jest.requireActual('../../app/(tabs)/train');
    expect(mockBodySetup).not.toHaveBeenCalled();
    expect(mockMediaSetup).not.toHaveBeenCalled();
    expect(mockImageSetup).not.toHaveBeenCalled();
  });
});
