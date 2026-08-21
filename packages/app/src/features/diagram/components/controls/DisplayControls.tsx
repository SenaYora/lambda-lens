import { InfoCircledIcon } from '@radix-ui/react-icons';
import { Flex, IconButton, Switch, Text, Tooltip } from '@radix-ui/themes';

type DisplayControlsProps = {
  compactMode: boolean;
  onCompactModeChange: (enabled: boolean) => void;
  colorizeGroups: boolean;
  onColorizeGroupsChange: (enabled: boolean) => void;
};

export const DisplayControls = ({
  compactMode,
  onCompactModeChange,
  colorizeGroups,
  onColorizeGroupsChange,
}: DisplayControlsProps) => (
  <Flex direction="column" gap="2">
    <Flex align="center" gap="2">
      <Text as="label" size="1" color="gray">
        <Flex align="center" gap="2">
          <Switch
            size="1"
            checked={compactMode}
            onCheckedChange={onCompactModeChange}
          />
          Compact mode
        </Flex>
      </Text>
      <Tooltip
        maxWidth="300px"
        content="Transpiles every number in its narrowest sound encoding — bare naturals wherever nothing signed flows — instead of the full signed-integer representation. Each mode is a real reduction of its own term; toggling keeps your place through a step alignment between the two traces."
      >
        <IconButton
          size="1"
          variant="ghost"
          color="gray"
          aria-label="About compact mode"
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
