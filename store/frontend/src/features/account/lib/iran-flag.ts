/** Plain green / white / red tricolour for Iran, with no emblem. Used instead of the library's flag. */
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480">' +
  '<rect width="640" height="160" fill="#239f40"/>' +
  '<rect y="160" width="640" height="160" fill="#fff"/>' +
  '<rect y="320" width="640" height="160" fill="#da0000"/>' +
  "</svg>";

export const IRAN_FLAG_SRC = `data:image/svg+xml,${encodeURIComponent(SVG)}`;