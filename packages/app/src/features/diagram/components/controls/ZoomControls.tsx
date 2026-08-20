import {
  EnterFullScreenIcon,
  MinusIcon,
  PlusIcon,
} from '@radix-ui/react-icons';
import { Flex, IconButton, Tooltip } from '@radix-ui/themes';
import type { RefObject } from 'react';
import { useControls } from 'react-zoom-pan-pinch';

type ZoomControlsProps = {
  fitTarget: RefObject<HTMLElement | null>;
};

export const ZoomControls = ({ fitTarget }: ZoomControlsProps) => {
  const { zoomIn, zoomOut, zoomToElement } = useControls();

  return (
    <Flex direction="column" gap="2">
      <Tooltip content="Zoom in" side="left">
        <IconButton
          size="1"
          variant="soft"
          color="gray"
          aria-label="Zoom in"
          onClick={() => zoomIn()}
        >
          <PlusIcon />
        </IconButton>
      </Tooltip>
      <Tooltip content="Zoom out" side="left">
        <IconButton
          size="1"
          variant="soft"
          color="gray"
          aria-label="Zoom out"
          onClick={() => zoomOut()}
        >
          <MinusIcon />
        </IconButton>
      </Tooltip>
      <Tooltip content="Fit to content" side="left">
        <IconButton
          size="1"
          variant="soft"
          color="gray"
          aria-label="Fit to content"
          onClick={() => {
            if (fitTarget.current) zoomToElement(fitTarget.current);
          }}
        >
          <EnterFullScreenIcon />
        </IconButton>
      </Tooltip>
    </Flex>
  );
};
