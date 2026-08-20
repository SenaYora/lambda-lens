import { javascript } from '@codemirror/lang-javascript';
import CodeMirror from '@uiw/react-codemirror';
import { useDebouncedCallback } from 'use-debounce';

import {
  selectSourceText,
  sourceChanged,
  useAppDispatch,
  useAppSelector,
} from '@/state';

const extensions = [javascript()];

type SourceViewProps = {
  appearance: 'light' | 'dark';
};

export const SourceView = ({ appearance }: SourceViewProps) => {
  const dispatch = useAppDispatch();
  const text = useAppSelector(selectSourceText);

  const onChange = useDebouncedCallback(
    (value: string) => dispatch(sourceChanged(value)),
    300,
  );

  return (
    <CodeMirror
      value={text}
      onChange={onChange}
      extensions={extensions}
      theme={appearance}
      height="100%"
      style={{ height: '100%', fontSize: '0.875rem' }}
    />
  );
};
