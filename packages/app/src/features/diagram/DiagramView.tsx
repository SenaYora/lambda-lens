import { Badge, Box, Flex } from '@radix-ui/themes';
import { type ComponentPropsWithoutRef, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';

import {
  compactModeToggled,
  selectCompactMode,
  selectCurrentCaption,
  selectCurrentTerm,
  selectOtherModeExhausted,
  selectRunOutcome,
  selectSourceText,
  selectTranspileResult,
  useAppDispatch,
  useAppSelector,
} from '@/state';

import { DisplayControls } from './components/controls/DisplayControls';
import { PlaybackControls } from './components/controls/PlaybackControls';
import { ZoomControls } from './components/controls/ZoomControls';
import { DiagnosticCallout } from './components/DiagnosticCallout';
import { TermNotation } from './components/term/TermNotation';
import { TrompDiagram } from './components/term/TrompDiagram';
import { usePlayback } from './hooks/usePlayback';

type DiagramViewProps = ComponentPropsWithoutRef<'div'>;

export const DiagramView = (props: DiagramViewProps) => {
  const dispatch = useAppDispatch();
  const source = useAppSelector(selectSourceText);
  const result = useAppSelector(selectTranspileResult);
  const term = useAppSelector(selectCurrentTerm);
  const caption = useAppSelector(selectCurrentCaption);
  const outcome = useAppSelector(selectRunOutcome);
  const compactMode = useAppSelector(selectCompactMode);
  const otherModeExhausted = useAppSelector(selectOtherModeExhausted);
  const playback = usePlayback();
  const diagramRef = useRef<HTMLDivElement>(null);
  const [colorizeGroups, setColorizeGroups] = useState(true);

  if (!result.ok) {
    return (
      <Flex align="center" justify="center" height="100%" p="4" {...props}>
        <DiagnosticCallout diagnostic={result.error} source={source} />
      </Flex>
    );
  }
  if (term === null) return null;

  return (
    <Flex direction="column" height="100%" {...props}>
      <Box
        flexGrow="1"
        minHeight="0"
        minWidth="0"
        position="relative"
        overflow="hidden"
      >
        <TransformWrapper
          minScale={0.2}
          maxScale={8}
          centerOnInit
          limitToBounds={false}
          wheel={{ step: 0.003 }}
          panning={{ velocityDisabled: true }}
        >
          <TransformComponent
            wrapperStyle={{ width: '100%', height: '100%', cursor: 'grab' }}
          >
            <TrompDiagram
              ref={diagramRef}
              term={term}
              colorized={colorizeGroups}
              label={`Tromp diagram of the term at step ${playback.step}`}
            />
          </TransformComponent>
          <Box position="absolute" top="3" right="3">
            <PlaybackControls
              step={playback.step}
              stepCount={playback.stepCount}
              playing={playback.playing}
              outcome={outcome}
              intervalMs={playback.intervalMs}
              onIntervalChange={playback.setIntervalMs}
              onTogglePlay={playback.togglePlay}
              onSeek={playback.seek}
            />
          </Box>
          <Box position="absolute" top="3" left="3">
            <DisplayControls
              compactMode={compactMode}
              onCompactModeChange={enabled =>
                dispatch(compactModeToggled(enabled))
              }
              colorizeGroups={colorizeGroups}
              onColorizeGroupsChange={setColorizeGroups}
            />
          </Box>
          {(caption !== null || otherModeExhausted) && (
            <Box position="absolute" bottom="3" left="3">
              <Flex direction="column" align="start" gap="1">
                {caption !== null && (
                  <Badge variant="soft" color="gray" size="2">
                    {caption}
                  </Badge>
                )}
                {otherModeExhausted && (
                  <Badge variant="soft" color="gray" size="2">
                    {compactMode
                      ? 'normal mode exceeds the step budget for this program'
                      : 'compact mode exceeds the step budget for this program'}
                  </Badge>
                )}
              </Flex>
            </Box>
          )}
          <Box position="absolute" bottom="3" right="3">
            <ZoomControls fitTarget={diagramRef} />
          </Box>
        </TransformWrapper>
      </Box>
      <TermNotation term={term} />
    </Flex>
  );
};
