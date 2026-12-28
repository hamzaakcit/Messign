import { createContext } from 'react';
import { navigationHref } from './registry';

export type LinkResolver = typeof navigationHref;

/** How the header and page sections turn a route id into an address. A page served outside the release routes overrides it. */
export const LinkResolverContext = createContext<LinkResolver>(navigationHref);
