import { ChevronLeftIcon, ChevronRightIcon } from '@radix-ui/react-icons';
import { Box, IconButton } from '@radix-ui/themes';
import classNames from 'classnames';
import { Separator } from 'react-resizable-panels';

import styles from './styles.module.scss';

type PanelSeparatorProps = {
  diagramFullscreen: boolean;
  toggleDiagramFullscreen: () => void;
};

export const PanelSeparator = ({
  toggleDiagramFullscreen,
  diagramFullscreen,
}: PanelSeparatorProps) => {
  return (
    <Separator className={styles.Separator}>
      <Box
        className={classNames(
          styles.ButtonContainer,
          diagramFullscreen && styles.ButtonContainerFullScreen,
        )}
        position="absolute"
        top="10%"
      >
        {diagramFullscreen ? (
          <IconButton
            highContrast
            size="2"
            radius="small"
            variant="solid"
            color="gray"
            onClick={toggleDiagramFullscreen}
            aria-label="Restore source panel"
          >
            <ChevronRightIcon />
          </IconButton>
        ) : (
          <IconButton
            size="1"
            highContrast
            radius="full"
            color="gray"
            variant="solid"
            onClick={toggleDiagramFullscreen}
            aria-label="Expand diagram to full width"
          >
            <ChevronLeftIcon />
          </IconButton>
        )}
      </Box>
    </Separator>
  );
};
