#!/bin/sh

AWS_PROFILE="$AWS_PROFILE" _awsp_prompt "$@"

awsp_file="${HOME}/.awsp"
selected_profile=""

if [ -f "$awsp_file" ]
then
  selected_profile="$(cat "$awsp_file")"
fi

if [ -z "$selected_profile" ]
then
  unset AWS_PROFILE
else
  export AWS_PROFILE="$selected_profile"
fi
