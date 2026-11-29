// Synthetic key-like texts for resume-sg#84. Built at run time so that no key-shaped literal is written in a file.
/** "sk-ant-" */
export const P = ["sk", "ant", ""].join("-");
/** A key-like text: the prefix and 24 more characters (matches /sk-ant-[A-Za-z0-9_-]{20,}/). */
export const LIKE = `${P}api03-SYNTHETIC0000aaaa`;
/** A key-like text for the x-api-key header. */
export const HEADER_KEY = `${P}api03-HEADERKEY0000000000aaaa`;
/** The pattern of the owner's request. */
export const PATTERN = /sk-ant-[A-Za-z0-9_-]{20,}/;
/** A current key of 28 characters that is not in the sk-ant- format (substring check only). */
export const LONG_KEY = "test-key-not-real-0123456789";
/** A current key of 17 characters (equality check only). */
export const SHORT_KEY = "test-key-not-real";
