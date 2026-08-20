import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MoonIcon,
  SunIcon,
} from '@radix-ui/react-icons';
import { Box, Flex, Heading, IconButton, Theme } from '@radix-ui/themes';
import { useState } from 'react';
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels';

import { DiagramView } from '@/features/diagram/DiagramView';
import { SourceView } from '@/features/source/SourceView';
import { useAppearance } from '@/hooks/useAppearance';

export const App = () => {
  const { appearance, toggleAppearance } = useAppearance();
  const sourcePanel = usePanelRef();
  const [diagramFullscreen, setDiagramFullscreen] = useState(false);

  const toggleDiagramFullscreen = () => {
    const panel = sourcePanel.current;
    if (!panel) return;
    if (panel.isCollapsed()) panel.expand();
    else panel.collapse();
  };

  return (
    <Theme
      appearance={appearance}
      accentColor="indigo"
      grayColor="slate"
      radius="medium"
    >
      <Flex direction="column" height="100dvh">
        <Flex
          asChild
          align="center"
          justify="between"
          px="4"
          py="2"
          style={{ borderBottom: '1px solid var(--gray-a5)' }}
        >
          <header>
            <Heading as="h1" size="3">
              lambda-lens
            </Heading>
            <IconButton
              variant="ghost"
              color="gray"
              onClick={toggleAppearance}
              aria-label={
                appearance === 'dark'
                  ? 'Switch to light theme'
                  : 'Switch to dark theme'
              }
            >
              {appearance === 'dark' ? <SunIcon /> : <MoonIcon />}
            </IconButton>
          </header>
        </Flex>
        <Flex asChild flexGrow="1" minHeight="0">
          <main>
            <Group orientation="horizontal" style={{ width: '100%' }}>
              <Panel
                panelRef={sourcePanel}
                defaultSize="35"
                minSize="15"
                maxSize="50"
                collapsible
                onResize={size => setDiagramFullscreen(size.asPercentage === 0)}
                style={{ overflow: 'hidden' }}
              >
                <SourceView appearance={appearance} />
              </Panel>
              <Separator
                style={{
                  position: 'relative',
                  width: '1px',
                  background: 'var(--gray-a5)',
                  zIndex: 1,
                }}
              >
                {diagramFullscreen ? (
                  <Box
                    position="absolute"
                    top="8%"
                    style={{
                      backgroundColor: 'black',
                      transform: 'translate(-4px, -50%)',
                    }}
                  >
                    <IconButton
                      size="2"
                      radius="small"
                      variant="outline"
                      color="gray"
                      onClick={toggleDiagramFullscreen}
                      aria-label="Restore source panel"
                    >
                      <ChevronRightIcon />
                    </IconButton>
                  </Box>
                ) : (
                  <Box
                    position="absolute"
                    top="8%"
                    left={'50%'}
                    style={{
                      borderRadius: '100%',
                      backgroundColor: 'black',
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    <IconButton
                      size="1"
                      radius="full"
                      variant="surface"
                      color="gray"
                      onClick={toggleDiagramFullscreen}
                      aria-label="Expand diagram to full width"
                    >
                      <ChevronLeftIcon />
                    </IconButton>
                  </Box>
                )}
              </Separator>
              <Panel
                minSize="50"
                style={{ overflow: 'hidden', background: 'var(--gray-a2)' }}
              >
                <DiagramView />
              </Panel>
            </Group>
          </main>
        </Flex>
      </Flex>
    </Theme>
  );
};
