#!/usr/bin/env node

import { createReadStream, realpathSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { styleText } from 'node:util';
import {
  createPrompt,
  isBackspaceKey,
  isDownKey,
  isEnterKey,
  isNumberKey,
  isUpKey,
  makeTheme,
  Separator,
  useEffect,
  useKeypress,
  useMemo,
  usePagination,
  usePrefix,
  useRef,
  useState,
  ValidationError,
} from '@inquirer/core';
import { cursorHide } from '@inquirer/ansi';
import figures from '@inquirer/figures';
import inquirer from 'inquirer';

const homeDir = process.env['HOME'];
const profileRegex = /\[profile .*]/g;
const bracketsRemovalRegx = /(\[profile )|(\])/g;
const defaultProfileChoice = 'default';
const profileActionPromptType = 'profile-action-select';
const switchAction = 'switch';
const deleteAction = 'delete';
const defaultImportedProfileRegion = 'us-east-1';
const defaultImportedProfileOutput = 'json';

const selectTheme = {
  icon: { cursor: figures.pointer },
  style: {
    disabled: (text) => styleText('dim', text),
    description: (text) => styleText('cyan', text),
    keysHelpTip: (keys) => keys
      .map(([key, action]) => `${styleText('bold', key)} ${styleText('dim', action)}`)
      .join(styleText('dim', ' • ')),
  },
  i18n: {
    deleteDisabledError: 'The default profile cannot be deleted.',
    disabledError: 'This option is disabled and cannot be selected.',
  },
  indexMode: 'hidden',
  keybindings: [],
};

const isSelectable = (item) => {
  return !Separator.isSeparator(item) && !item.disabled;
};

const isNavigable = (item) => {
  return !Separator.isSeparator(item);
};

const normalizeChoices = (choices) => {
  return choices.map((choice) => {
    if (Separator.isSeparator(choice)) {
      return choice;
    }

    if (typeof choice !== 'object' || choice === null || !('value' in choice)) {
      const name = String(choice);

      return {
        value: choice,
        name,
        short: name,
        disabled: false,
      };
    }

    const name = choice.name ?? String(choice.value);
    const normalizedChoice = {
      value: choice.value,
      name,
      short: choice.short ?? name,
      disabled: choice.disabled ?? false,
    };

    if (choice.description) {
      normalizedChoice.description = choice.description;
    }

    return normalizedChoice;
  });
};

const profileActionSelect = createPrompt((config, done) => {
  const { loop = true, pageSize = 7 } = config;
  const theme = makeTheme(selectTheme, config.theme);
  const { keybindings } = theme;
  const [status, setStatus] = useState('idle');
  const prefix = usePrefix({ status, theme });
  const searchTimeoutRef = useRef();
  const searchEnabled = !keybindings.includes('vim');
  const items = useMemo(() => normalizeChoices(config.choices), [config.choices]);
  const bounds = useMemo(() => {
    const first = items.findIndex(isNavigable);
    const last = items.findLastIndex(isNavigable);

    if (first === -1) {
      throw new ValidationError('[profile-action-select prompt] No selectable choices.');
    }

    return { first, last };
  }, [items]);
  const defaultItemIndex = useMemo(() => {
    if (!('default' in config)) {
      return -1;
    }

    return items.findIndex((item) => {
      return isSelectable(item) && item.value.profile === config.default.profile;
    });
  }, [config.default, items]);
  const [active, setActive] = useState(defaultItemIndex === -1 ? bounds.first : defaultItemIndex);
  const selectedChoice = items[active];

  if (selectedChoice == null || Separator.isSeparator(selectedChoice)) {
    throw new Error('Active index does not point to a choice');
  }

  const [errorMsg, setError] = useState();

  useKeypress((key, rl) => {
    clearTimeout(searchTimeoutRef.current);

    if (errorMsg) {
      setError(undefined);
    }

    if (isEnterKey(key)) {
      if (selectedChoice.disabled) {
        setError(theme.i18n.disabledError);
      } else {
        setStatus('done');
        done(selectedChoice.value);
      }
    } else if (isBackspaceKey(key) || key.name === 'delete') {
      rl.clearLine(0);

      if (selectedChoice.value.deleteAction) {
        setStatus('done');
        done(selectedChoice.value.deleteAction);
      } else {
        setError(theme.i18n.deleteDisabledError);
      }
    } else if (isUpKey(key, keybindings) || isDownKey(key, keybindings)) {
      rl.clearLine(0);

      if (
        loop ||
        (isUpKey(key, keybindings) && active !== bounds.first) ||
        (isDownKey(key, keybindings) && active !== bounds.last)
      ) {
        const offset = isUpKey(key, keybindings) ? -1 : 1;
        let next = active;

        do {
          next = (next + offset + items.length) % items.length;
        } while (!isNavigable(items[next]));

        setActive(next);
      }
    } else if (isNumberKey(key) && !Number.isNaN(Number(rl.line))) {
      const selectedIndex = Number(rl.line) - 1;
      let selectableIndex = -1;
      const position = items.findIndex((item) => {
        if (Separator.isSeparator(item)) {
          return false;
        }

        selectableIndex++;
        return selectableIndex === selectedIndex;
      });
      const item = items[position];

      if (item != null && isSelectable(item)) {
        setActive(position);
      }

      searchTimeoutRef.current = setTimeout(() => {
        rl.clearLine(0);
      }, 700);
    } else if (searchEnabled) {
      const searchTerm = rl.line.toLowerCase();
      const matchIndex = items.findIndex((item) => {
        if (Separator.isSeparator(item) || !isSelectable(item)) {
          return false;
        }

        return item.name.toLowerCase().startsWith(searchTerm);
      });

      if (matchIndex !== -1) {
        setActive(matchIndex);
      }

      searchTimeoutRef.current = setTimeout(() => {
        rl.clearLine(0);
      }, 700);
    }
  });

  useEffect(() => () => {
    clearTimeout(searchTimeoutRef.current);
  }, []);

  const message = theme.style.message(config.message, status);
  const helpLine = theme.style.keysHelpTip([
    ['up/down', 'navigate'],
    ['enter', 'select'],
    ['backspace', 'delete'],
  ]);
  let separatorCount = 0;
  const page = usePagination({
    items,
    active,
    renderItem({ item, isActive, index }) {
      if (Separator.isSeparator(item)) {
        separatorCount++;
        return ` ${item.separator}`;
      }

      const cursor = isActive ? theme.icon.cursor : ' ';
      const indexLabel = theme.indexMode === 'number' ? `${index + 1 - separatorCount}. ` : '';

      if (item.disabled) {
        const disabledLabel = typeof item.disabled === 'string' ? item.disabled : '(disabled)';
        const disabledCursor = isActive ? theme.icon.cursor : '-';

        return theme.style.disabled(`${disabledCursor} ${indexLabel}${item.name} ${disabledLabel}`);
      }

      const color = isActive ? theme.style.highlight : (x) => x;

      return color(`${cursor} ${indexLabel}${item.name}`);
    },
    pageSize,
    loop,
  });

  if (status === 'done') {
    return [prefix, message, theme.style.answer(selectedChoice.short)]
      .filter(Boolean)
      .join(' ');
  }

  const { description } = selectedChoice;
  const lines = [
    [prefix, message].filter(Boolean).join(' '),
    page,
    ' ',
    description ? theme.style.description(description) : '',
    errorMsg ? theme.style.error(errorMsg) : '',
    helpLine,
  ]
    .filter(Boolean)
    .join('\n')
    .trimEnd();

  return `${lines}${cursorHide}`;
});

inquirer.registerPrompt(profileActionPromptType, profileActionSelect);

export const parseProfiles = (data) => {
  const matches = data.match(profileRegex);

  if (!matches) {
    return [];
  }

  const profiles = matches.map((match) => {
    return match.replace(bracketsRemovalRegx, '');
  });

  profiles.push(defaultProfileChoice);

  return profiles;
};

export const profileValueForConfig = (profile) => {
  return profile === defaultProfileChoice ? '' : profile;
};

export const parseAssumeRoleCredentials = (data) => {
  let parsed;
  const trimmedData = data.trim();

  try {
    parsed = JSON.parse(trimmedData);
  } catch {
    const jsonStart = trimmedData.indexOf('{');
    const jsonEnd = trimmedData.lastIndexOf('}');

    if (jsonStart === -1 || jsonEnd === -1 || jsonEnd <= jsonStart) {
      throw new Error('Invalid assume-role JSON.');
    }

    try {
      parsed = JSON.parse(trimmedData.slice(jsonStart, jsonEnd + 1));
    } catch {
      throw new Error('Invalid assume-role JSON.');
    }
  }

  const credentials = parsed?.Credentials;
  const accessKeyId = credentials?.AccessKeyId;
  const secretAccessKey = credentials?.SecretAccessKey;
  const sessionToken = credentials?.SessionToken;

  if (!accessKeyId || !secretAccessKey || !sessionToken) {
    throw new Error('Assume-role JSON must include Credentials.AccessKeyId, Credentials.SecretAccessKey, and Credentials.SessionToken.');
  }

  return {
    accessKeyId,
    secretAccessKey,
    sessionToken,
  };
};

const stripValueQuotes = (value) => {
  const trimmedValue = value.trim();
  const quote = trimmedValue[0];

  if ((quote === '"' || quote === "'") && trimmedValue.at(-1) === quote) {
    return trimmedValue.slice(1, -1);
  }

  return trimmedValue;
};

const parseStaticCredentials = (data) => {
  const values = {};

  for (const line of data.split('\n')) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*[:=]\s*(.*?)\s*$/i);

    if (!match) {
      continue;
    }

    values[match[1].toUpperCase()] = stripValueQuotes(match[2]);
  }

  const accessKeyId = values.AWS_ACCESS_KEY_ID;
  const secretAccessKey = values.AWS_SECRET_ACCESS_KEY || values.AWS_ACCESS_SECRET;

  if (!accessKeyId || !secretAccessKey) {
    throw new Error('Imported credentials must include AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY or AWS_ACCESS_SECRET.');
  }

  return {
    accessKeyId,
    secretAccessKey,
  };
};

export const parseImportedCredentials = (data) => {
  try {
    return parseAssumeRoleCredentials(data);
  } catch {
    return parseStaticCredentials(data);
  }
};

export const hasProfileSection = (data, sectionName) => {
  return data
    .split('\n')
    .some((line) => line.trim() === `[${sectionName}]`);
};

export const formatImportedCredentials = ({ accessKeyId, secretAccessKey, sessionToken }) => {
  const lines = [
    `aws_access_key_id = ${accessKeyId}`,
    `aws_secret_access_key = ${secretAccessKey}`,
  ];

  if (sessionToken) {
    lines.push(`aws_session_token = ${sessionToken}`);
  }

  return lines.join('\n');
};

export const formatAssumeRoleCredentials = formatImportedCredentials;

export const buildProfileActionChoices = (profiles) => {
  return profiles.map((profile) => {
    const value = {
      action: switchAction,
      profile,
      deleteAction: profile === defaultProfileChoice
        ? null
        : {
            action: deleteAction,
            profile,
          },
    };

    return {
      name: profile,
      short: profile,
      value,
    };
  });
};

export const buildProfileQuestion = (profiles, currentProfile) => {
  const choices = buildProfileActionChoices(profiles);
  const defaultProfile = currentProfile || defaultProfileChoice;
  const defaultChoice = choices.find((choice) => {
    return choice.value.profile === defaultProfile;
  });

  return [
    {
      type: profileActionPromptType,
      name: 'profileAction',
      message: 'Choose a profile',
      choices,
      default: defaultChoice?.value || choices.at(-1)?.value,
    }
  ];
};

export const removeProfileSection = (data, sectionName) => {
  const lines = data.split('\n');
  const output = [];
  let skipping = false;
  let removed = false;

  for (const line of lines) {
    const trimmedLine = line.trim();
    const isHeader = /^\[[^\]]+\]\s*$/.test(trimmedLine);

    if (isHeader && trimmedLine === `[${sectionName}]`) {
      skipping = true;
      removed = true;
      continue;
    }

    if (isHeader && skipping) {
      skipping = false;

      while (output.at(-1) === '') {
        output.pop();
      }
    }

    if (!skipping) {
      output.push(line);
    }
  }

  if (!removed) {
    return data;
  }

  while (output[0] === '') {
    output.shift();
  }

  return output.join('\n');
};

export const upsertProfileSection = (data, sectionName, sectionBody) => {
  const section = `[${sectionName}]\n${sectionBody}\n`;
  const removedData = removeProfileSection(data, sectionName).trim();

  if (!removedData) {
    return section;
  }

  return `${section}\n${removedData}\n`;
};

export const deleteProfileFromData = ({ profile, configData, credentialsData, selectedProfile }) => {
  if (profile === defaultProfileChoice) {
    return {
      configData,
      credentialsData,
      selectedProfile,
    };
  }

  return {
    configData: removeProfileSection(configData, `profile ${profile}`),
    credentialsData: removeProfileSection(credentialsData, profile),
    selectedProfile: selectedProfile.trim() === profile ? '' : selectedProfile,
  };
};

export const shouldContinueAfterProfileAction = (profileAction) => {
  return profileAction?.action === deleteAction;
};

const promptProfileChoice = (data) => {
  const profiles = parseProfiles(data);

  if (!profiles.length) {
    console.log('No profiles found.');
    console.log('Refer to this guide for help on setting up a new AWS profile:');
    console.log('https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-getting-started.html');

    return;
  }

  const profileChoice = buildProfileQuestion(profiles, process.env.AWS_PROFILE);

  return inquirer.prompt(profileChoice);
};

const readAwsProfiles = () => {
  return readFile(`${homeDir}/.aws/config`, 'utf8');
};

const readAwsConfigForWrite = () => {
  return readFile(`${homeDir}/.aws/config`, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') {
      return '';
    }

    throw error;
  });
};

const readAwsCredentials = () => {
  return readFile(`${homeDir}/.aws/credentials`, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') {
      return '';
    }

    throw error;
  });
};

const readSelectedProfile = () => {
  return readFile(`${homeDir}/.awsp`, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') {
      return '';
    }

    throw error;
  });
};

const readStdin = () => {
  return new Promise((resolve, reject) => {
    let data = '';

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => {
      resolve(data);
    });
    process.stdin.on('error', reject);
  });
};

const getAddArgument = (argv) => {
  const equalsArg = argv.find((arg) => arg.startsWith('--add='));

  if (equalsArg) {
    return equalsArg.slice('--add='.length);
  }

  const addIndex = argv.indexOf('--add');

  if (addIndex === -1) {
    return undefined;
  }

  return argv[addIndex + 1] ?? null;
};

const readImportedCredentialsInput = async (argv) => {
  const addArgument = getAddArgument(argv);

  if (typeof addArgument === 'string') {
    return {
      data: addArgument,
      usedStdin: false,
    };
  }

  if (process.stdin.isTTY) {
    throw new Error('Missing credentials. Pass them after --add or pipe them on stdin.');
  }

  const data = await readStdin();

  if (!data.trim()) {
    throw new Error('Missing credentials. Pass them after --add or pipe them on stdin.');
  }

  return {
    data,
    usedStdin: true,
  };
};

const createPromptForImport = (usedStdin) => {
  if (!usedStdin) {
    return inquirer.prompt;
  }

  try {
    const ttyInput = createReadStream('/dev/tty');
    const prompt = inquirer.createPromptModule({
      input: ttyInput,
      output: process.stdout,
    });

    return async (questions) => {
      try {
        return await prompt(questions);
      } finally {
        ttyInput.destroy();
      }
    };
  } catch {
    return inquirer.prompt;
  }
};

const promptImportedProfileName = async (credentialsData, prompt) => {
  const answers = await prompt([
    {
      type: 'input',
      name: 'profile',
      message: 'Save as AWS profile',
      validate: (value) => {
        const profileName = value.trim();

        if (!profileName) {
          return 'Profile name is required.';
        }

        if (profileName.includes('[') || profileName.includes(']')) {
          return 'Profile name cannot contain [ or ].';
        }

        return true;
      },
      filter: (value) => value.trim(),
    },
    {
      type: 'confirm',
      name: 'overwrite',
      message: (answers) => `Profile "${answers.profile}" already exists. Overwrite?`,
      default: false,
      when: (answers) => hasProfileSection(credentialsData, answers.profile),
    },
  ]);

  if (hasProfileSection(credentialsData, answers.profile) && !answers.overwrite) {
    return null;
  }

  return answers.profile;
};

const configSectionNameForProfile = (profile) => {
  return profile === defaultProfileChoice ? defaultProfileChoice : `profile ${profile}`;
};

const writeImportedProfile = async ({ profile, credentials, credentialsData, configData }) => {
  const credentialsBody = formatImportedCredentials(credentials);
  const configSectionName = configSectionNameForProfile(profile);
  const updatedCredentialsData = upsertProfileSection(credentialsData, profile, credentialsBody);
  const updatedConfigData = hasProfileSection(configData, configSectionName)
    ? configData
    : upsertProfileSection(
      configData,
      configSectionName,
      `region = ${defaultImportedProfileRegion}\noutput = ${defaultImportedProfileOutput}`,
    );

  await mkdir(`${homeDir}/.aws`, { recursive: true });
  await Promise.all([
    writeFile(`${homeDir}/.aws/credentials`, updatedCredentialsData, { flag: 'w' }),
    writeFile(`${homeDir}/.aws/config`, updatedConfigData, { flag: 'w' }),
    writeFile(`${homeDir}/.awsp`, profileValueForConfig(profile), { flag: 'w' }),
  ]);
};

const importProfile = async (argv) => {
  const { data, usedStdin } = await readImportedCredentialsInput(argv);
  const credentials = parseImportedCredentials(data);
  const [credentialsData, configData] = await Promise.all([
    readAwsCredentials(),
    readAwsConfigForWrite(),
  ]);
  const profile = await promptImportedProfileName(
    credentialsData,
    createPromptForImport(usedStdin),
  );

  if (!profile) {
    console.log('Import cancelled.');
    return;
  }

  await writeImportedProfile({
    profile,
    credentials,
    credentialsData,
    configData,
  });

  console.log(`Saved profile "${profile}".`);
};

const deleteProfile = async (profile) => {
  if (profile === defaultProfileChoice) {
    console.log('The default profile cannot be deleted.');
    return;
  }

  const [configData, credentialsData, selectedProfile] = await Promise.all([
    readAwsProfiles(),
    readAwsCredentials(),
    readSelectedProfile(),
  ]);
  const updatedData = deleteProfileFromData({
    profile,
    configData,
    credentialsData,
    selectedProfile,
  });

  await Promise.all([
    writeFile(`${homeDir}/.aws/config`, updatedData.configData, { flag: 'w' }),
    writeFile(`${homeDir}/.aws/credentials`, updatedData.credentialsData, { flag: 'w' }),
    writeFile(`${homeDir}/.awsp`, updatedData.selectedProfile, { flag: 'w' }),
  ]);

  console.log(`Deleted profile "${profile}".`);
};

const handleProfileAction = (answers) => {
  if (!answers) {
    return false;
  }

  if (answers.profileAction.action === deleteAction) {
    return deleteProfile(answers.profileAction.profile).then(() => true);
  }

  return writeFile(`${homeDir}/.awsp`, profileValueForConfig(answers.profileAction.profile), { flag: 'w' })
    .then(() => false);
};

const promptAndHandleProfileAction = async () => {
  let shouldContinue = true;

  while (shouldContinue) {
    const answers = await readAwsProfiles().then(promptProfileChoice);

    shouldContinue = shouldContinueAfterProfileAction(answers?.profileAction);
    await handleProfileAction(answers);
  }
};

const run = async (argv = process.argv.slice(2)) => {
  if (argv.includes('--add') || argv.some((arg) => arg.startsWith('--add='))) {
    await importProfile(argv);
    return;
  }

  console.log('AWS Profile Switcher');

  await promptAndHandleProfileAction();
};

const isCliEntrypoint = (scriptPath, moduleUrl) => {
  if (!scriptPath) {
    return false;
  }

  try {
    return realpathSync(scriptPath) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return pathToFileURL(scriptPath).href === moduleUrl;
  }
};

if (isCliEntrypoint(process.argv[1], import.meta.url)) {
  run().catch(error => {
    console.log('Error:', error.message || error);
    process.exit(1);
  });
}
