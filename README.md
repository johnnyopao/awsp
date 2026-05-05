# AWSP - AWS Profile Switcher

Easily switch between AWS Profiles

<img src="demo.gif" width="500">

## Prereqs
Install Node.js 20.12.0 or newer.

Setup your profiles using the aws cli

```sh
aws configure --profile PROFILE_NAME
```

You can also leave out the `--profile PROFILE_NAME` param to set your `default` credentials

Refer to this doc for more information
https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-getting-started.html

## Setup

```sh
npm install -g awsp
```

Add the following to your `.bashrc` or `.zshrc` config
```sh
alias awsp="source _awsp"
```

## Usage
```sh
awsp
```

Import pasted static access keys:

```sh
awsp --add 'AWS_ACCESS_KEY_ID: AKIA...
AWS_ACCESS_SECRET: ...'
```

`AWS_SECRET_ACCESS_KEY` is also accepted:

```sh
awsp --add 'AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...'
```

Import temporary credentials from `aws sts assume-role` output:

```sh
awsp --add '{"Credentials":{"AccessKeyId":"...","SecretAccessKey":"...","SessionToken":"..."}}'
```

You can also pipe the JSON output:

```sh
aws sts assume-role --role-arn arn:aws:iam::123456789012:role/target --role-session-name target | awsp --add
```

AWSP will prompt for the profile name, write the credentials to `~/.aws/credentials`, add a default config section when needed, and switch the current shell to that profile.

## Show your AWS Profile in your shell prompt
For better visibility into what your shell is set to it's helpful to configure your prompt to show the value of the env variable `AWS_PROFILE`.

<img src="screenshot.png" width="300">

Here's a sample of my zsh prompt config using oh-my-zsh themes

```sh
function aws_prof {
  local profile="${AWS_PROFILE:=default}"

  echo "%{$fg_bold[blue]%}aws:(%{$fg[yellow]%}${profile}%{$fg_bold[blue]%})%{$reset_color%} "
}
```

```sh
PROMPT='OTHER_PROMPT_STUFF $(aws_prof)'
```
