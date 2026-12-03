import { useSyncExternalStore } from 'react';
import { onTopicStore, topicStore } from '../data/mailbox';

/** The mail categories as GSP · Admin keeps them (3 Dec), read live by every role's Inbox and Mail tab. */
export const useTopicStore = () => useSyncExternalStore(onTopicStore, topicStore, topicStore);
