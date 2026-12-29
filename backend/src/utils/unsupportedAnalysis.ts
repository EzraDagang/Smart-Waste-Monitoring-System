// Explicit requests that are easy to mistake for a supported summary or comparison.
// Gemini handles other unavailable operations through the same unsupportedAnalysis reason.
const statistics = [
    ['median', /\bmedians?\b/gi],
    ['standard deviation', /\b(?:standard[ -]+deviations?|std\.?[ -]*dev(?:iation)?|stdev)\b/gi],
    ['correlation', /\b(?:correlations?|correlat(?:e[ds]?|ing)|pearson['’]?s? r|spearman['’]?s? rho)\b/gi],
    ['variance', /\b(?:sample |population |statistical )?variance\b/gi],
    ['interquartile range', /\b(?:interquartile range|iqr)\b/gi],
    ['percentiles', /\b(?:percentiles?|p(?:[1-9]\d?|100)(?= (?:of|for|weight)\b))\b/gi],
    ['quartiles', /\bquartiles?\b/gi],
    ['mode', /\b(?:statistical mode|modal (?:value|weight)|mode of (?:the )?(?:weights?|values?)|mode per submission)\b/gi],
] as const;

export function requestedStatistic(question: string) {
    const text = question.replace(/\s+/g, ' ');
    for (const [label, pattern] of statistics) {
        for (const match of text.matchAll(pattern)) {
            // Allow explicit corrections such as "use the average instead of the median".
            const prefix = text.slice(0, match.index);
            if (/\b(?:instead of|rather than|not|ignore|exclude|without|don't use|do not use) (?:the )?$/i.test(prefix)) continue;
            return label;
        }
    }
    return undefined;
}
