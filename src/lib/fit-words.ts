// how well a programme fits, in words, as the phone apps say it (ivyward-ios, ProgrammeView). pure
export const fitWords = (fit: number | null): string => (fit === null || fit < 1 ? "Not scored yet" : fit >= 8 ? "A strong fit" : fit >= 6 ? "A good fit" : fit >= 4 ? "A stretch" : "A long shot");
export const awardFit: Record<string, string> = { strong: "A strong fit", possible: "A possible fit", long_shot: "A long shot" };
