import { InfoCircledIcon } from '@radix-ui/react-icons';
import { Flex, IconButton, Switch, Text, Tooltip } from '@radix-ui/themes';

type DisplayControlsProps = {
  compactNotation: boolean;
  onCompactNotationChange: (enabled: boolean) => void;
  colorizeGroups: boolean;
  onColorizeGroupsChange: (enabled: boolean) => void;
};

export const DisplayControls = ({
  compactNotation,
  onCompactNotationChange,
  colorizeGroups,
  onColorizeGroupsChange,
}: DisplayControlsProps) => (
  <Flex direction="column" gap="2">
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
        content="Draws intact values and operators as small labeled boxes instead of their full encodings, and plays the machinery inside an operator as one captioned step — expandable by turning this off. Every frame is a real term of the same reduction; only how much detail you see changes."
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
    <Flex align="center" gap="2">
      <Text as="label" size="1" color="gray">
        <Flex align="center" gap="2">
          <Switch
            size="1"
            checked={colorizeGroups}
            onCheckedChange={onColorizeGroupsChange}
          />
          Colorize groups
        </Flex>
      </Text>
      <Tooltip
        maxWidth="300px"
        content="Gives each λ-abstraction and the variable lines it binds a shared color, so you can trace which binder a variable belongs to at a glance. The application bars stay neutral, and the redex highlight always wins."
      >
        <IconButton
          size="1"
          variant="ghost"
          color="gray"
          aria-label="About group colorization"
        >
          <InfoCircledIcon />
        </IconButton>
      </Tooltip>
    </Flex>
  </Flex>
);
