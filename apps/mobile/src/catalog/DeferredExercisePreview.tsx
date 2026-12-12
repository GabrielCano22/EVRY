import type { ComponentProps } from 'react';
import type { ExercisePreview } from './ExercisePreview';

export function DeferredExercisePreview(props: ComponentProps<typeof ExercisePreview>) {
  // Native image and file modules are only needed when the user opens a preview.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { ExercisePreview: Preview } = require('./ExercisePreview') as typeof import('./ExercisePreview');
  return <Preview {...props} />;
}
