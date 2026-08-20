import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
} from '@radix-ui/react-icons';
import {
  Flex,
  IconButton,
  Select,
  Slider,
  Text,
  Tooltip,
} from '@radix-ui/themes';

import type { ReductionOutcome } from '@lambda-lens/core';

const intervalsMs = [100, 250, 500, 1000, 2000];

type PlaybackControlsProps = {
  step: number;
  stepCount: number;
  playing: boolean;
  outcome: ReductionOutcome | null;
  intervalMs: number;
  onIntervalChange: (intervalMs: number) => void;
  onTogglePlay: () => void;
  onSeek: (step: number) => void;
};

export const PlaybackControls = ({
  step,
  stepCount,
  playing,
  outcome,
  intervalMs,
  onIntervalChange,
  onTogglePlay,
  onSeek,
}: PlaybackControlsProps) => {
  const exhausted = outcome === 'budget-exhausted';

  return (
    <Flex align="center" gap="2">
      <Select.Root
        size="1"
        value={String(intervalMs)}
        onValueChange={value => onIntervalChange(Number(value))}
      >
        <Tooltip content="Time between two β-reductions">
          <Select.Trigger
            variant="soft"
            color="gray"
            aria-label="Time between two β-reductions"
          />
        </Tooltip>
        <Select.Content>
          {intervalsMs.map(ms => (
            <Select.Item key={ms} value={String(ms)}>
              {ms / 1000} s
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>
      <Tooltip content="Step back">
        <IconButton
          size="1"
          variant="soft"
          color="gray"
          aria-label="Step back"
          disabled={step === 0}
          onClick={() => onSeek(step - 1)}
        >
          <ChevronLeftIcon />
        </IconButton>
      </Tooltip>
      <Tooltip content={playing ? 'Pause' : 'Play'}>
        <IconButton
          size="1"
          aria-label={playing ? 'Pause' : 'Play'}
          disabled={stepCount === 0}
          onClick={onTogglePlay}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </IconButton>
      </Tooltip>
      <Tooltip content="Step forward">
        <IconButton
          size="1"
          variant="soft"
          color="gray"
          aria-label="Step forward"
          disabled={step >= stepCount}
          onClick={() => onSeek(step + 1)}
        >
          <ChevronRightIcon />
        </IconButton>
      </Tooltip>
      <Slider
        size="1"
        min={0}
        max={stepCount}
        value={[step]}
        disabled={stepCount === 0}
        aria-label="Reduction step"
        onValueChange={([value]) => onSeek(value ?? 0)}
        style={{ width: 120 }}
      />
      <Tooltip
        content={
          exhausted
            ? `Stopped after ${stepCount} steps without reaching a normal form — this term may never terminate`
            : 'Current β-reduction step'
        }
      >
        <Text size="1" color="gray" wrap="nowrap" tabIndex={0}>
          {step} / {stepCount}
          {exhausted ? '+' : ''}
        </Text>
      </Tooltip>
    </Flex>
  );
};
