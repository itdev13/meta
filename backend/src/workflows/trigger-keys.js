/**
 * Single source of truth for workflow trigger + action keys. These keys must match the
 * trigger/action "key" registered in the GHL Marketplace app dashboard exactly.
 */
const TRIGGERS = {
  MESSAGE_RECEIVED: 'greenline_message_received',
  NEW_CONTACT: 'greenline_new_contact',
  MEDIA_RECEIVED: 'greenline_media_received',
  PHONE_REPLY: 'greenline_phone_reply',
  MESSAGE_FAILED: 'greenline_message_failed',
  NUMBER_DISCONNECTED: 'greenline_number_disconnected',
  // feature: rules
  KEYWORD_RECEIVED: 'greenline_keyword_received',
  // feature: consent
  CONTACT_OPTED_OUT: 'greenline_contact_opted_out',
  CONTACT_OPTED_IN: 'greenline_contact_opted_in',
  // feature: groups
  GROUP_MESSAGE_RECEIVED: 'greenline_group_message_received',
  // feature: calls
  CALL_RECEIVED: 'greenline_call_received',
};

const ACTIONS = {
  SEND_MESSAGE: 'greenline_send_message',
  SEND_MEDIA: 'greenline_send_media',
  SEND_TO_NUMBER: 'greenline_send_to_number',
  CHECK_NUMBER: 'greenline_check_number',
  // feature: rules (templates)
  SEND_TEMPLATE: 'greenline_send_template',
  // feature: consent
  OPT_IN_CONTACT: 'greenline_opt_in_contact',
  OPT_OUT_CONTACT: 'greenline_opt_out_contact',
  // feature: groups
  SEND_TO_GROUP: 'greenline_send_to_group',
};

module.exports = { TRIGGERS, ACTIONS };
