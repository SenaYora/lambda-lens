import { Box, Flex, Grid, Heading, Theme } from '@radix-ui/themes';

import { DiagramView } from '@/features/diagram/DiagramView';
import { SourceView } from '@/features/source/SourceView';
import { useSystemAppearance } from '@/hooks/useSystemAppearance';

export const App = () => {
  const appearance = useSystemAppearance();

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
          px="4"
          py="2"
          style={{ borderBottom: '1px solid var(--gray-a5)' }}
        >
          <header>
            <Heading as="h1" size="3">
              lambda-lens
            </Heading>
          </header>
        </Flex>
        <Grid asChild columns="2" flexGrow="1" minHeight="0">
          <main>
            <Box
              asChild
              minWidth="0"
              overflow="hidden"
              style={{ borderRight: '1px solid var(--gray-a5)' }}
            >
              <section aria-label="Source">
                <SourceView appearance={appearance} />
              </section>
            </Box>
            <Flex
              asChild
              align="center"
              justify="center"
              minWidth="0"
              style={{ background: 'var(--gray-a2)' }}
            >
              <section aria-label="Diagram">
                <DiagramView />
              </section>
            </Flex>
          </main>
        </Grid>
      </Flex>
    </Theme>
  );
};
