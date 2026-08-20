import { InfoCircledIcon } from '@radix-ui/react-icons';
import { Flex, IconButton, Switch, Text, Tooltip } from '@radix-ui/themes';

type DisplayControlsProps = {
  compactNotation: boolean;
  onCompactNotationChange: (enabled: boolean) => void;
};

export const DisplayControls = ({
  compactNotation,
  onCompactNotationChange,
}: DisplayControlsProps) => (
  <Flex align="center" gap="2">
    <Text as="label" size="1" color="gray">
      <Flex align="center" gap="2">
        <Switch
          size="1"
          checked={compactNotation}
          onCheckedChange={onCompactNotationChange}
        />
        Compact notation
      </Flex>
    </Text>
    <Tooltip
      maxWidth="300px"
      content="Draws subterms recognized as a known encoding — a Church numeral, an arithmetic operator — as a small labeled glyph instead of their full structure. A glyph unfolds while it is being reduced and collapses again once it settles, so the diagram stays readable without hiding any computation."
    >
      <IconButton
        size="1"
        variant="ghost"
        color="gray"
        aria-label="About compact notation"
      >
        <InfoCircledIcon />
      </IconButton>
    </Tooltip>
  </Flex>
);
