export type FuzzyMatch = {
  candidate: string;
  isFuzzy: boolean;
  similarity: number;
};

export function levenshteinDistance(left: string, right: string) {
  const rows = left.length + 1;
  const columns = right.length + 1;
  const distances = Array.from({ length: rows }, () =>
    Array.from({ length: columns }, () => 0),
  );

  for (let row = 0; row < rows; row += 1) {
    distances[row][0] = row;
  }

  for (let column = 0; column < columns; column += 1) {
    distances[0][column] = column;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let column = 1; column < columns; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;
      distances[row][column] = Math.min(
        distances[row - 1][column] + 1,
        distances[row][column - 1] + 1,
        distances[row - 1][column - 1] + cost,
      );
    }
  }

  return distances[left.length][right.length];
}

export function similarityRatio(left: string, right: string) {
  const normalizedLeft = left.toLowerCase().trim();
  const normalizedRight = right.toLowerCase().trim();

  if (!normalizedLeft || !normalizedRight) {
    return 0;
  }

  if (normalizedLeft === normalizedRight) {
    return 1;
  }

  const maxLength = Math.max(normalizedLeft.length, normalizedRight.length);
  return 1 - levenshteinDistance(normalizedLeft, normalizedRight) / maxLength;
}

export function findBestFuzzyMatch({
  candidates,
  threshold,
  value,
}: {
  candidates: string[];
  threshold: number;
  value: string;
}): FuzzyMatch | null {
  let best: FuzzyMatch | null = null;

  for (const candidate of candidates) {
    const similarity = similarityRatio(value, candidate);

    if (similarity < threshold) {
      continue;
    }

    if (!best || similarity > best.similarity) {
      best = {
        candidate,
        isFuzzy: similarity < 1,
        similarity,
      };
    }
  }

  return best;
}
