/** What the address says when a worker comes back from Google (through Supabase). */
export interface GoogleReturn {
  /** The address carries a new sign-in, which supabase-js is about to pick up. */
  signedIn: boolean;
  /** Why it didn't finish, in plain words, or ''. */
  error: string;
  /** The address to show instead, so a reload doesn't repeat the message. */
  cleanUrl: string | null;
}

/** This site gets no email links, so a sign-in or an error in the address always comes from Google. */
export function readGoogleReturn(href: string): GoogleReturn {
  const url = new URL(href);
  const params = new URLSearchParams(`${url.search.slice(1)}&${url.hash.slice(1)}`);
  if (params.has('error')) {
    return {
      signedIn: false,
      error:
        params.get('error') === 'access_denied'
          ? 'Google sign-in was cancelled.'
          : 'Google sign-in didn’t work. Please try again, or use your email and password.',
      cleanUrl: url.pathname,
    };
  }
  return { signedIn: params.has('access_token'), error: '', cleanUrl: null };
}
