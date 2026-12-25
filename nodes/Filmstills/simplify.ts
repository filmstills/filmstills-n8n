import type { IDataObject } from 'n8n-workflow';

const pick = (item: IDataObject, names: string[]): IDataObject =>
	Object.fromEntries(
		names.filter((name) => item[name] !== undefined).map((name) => [name, item[name]]),
	);

const filmName = (item: IDataObject): IDataObject => {
	const film = (item.film ?? {}) as IDataObject;
	return { film: film.title ?? film.original_title ?? null, ...pick(film, ['year']) };
};

export const simplifyShot = (shot: IDataObject): IDataObject => ({
	...pick(shot, ['id']),
	...filmName(shot),
	...pick(shot, ['timecode', 'shot', 'light', 'colors', 'has_preview', 'url', 'thumbnail_url']),
	...pick(shot, ['people', 'people_note']),
});

/** A saved shot comes without the year, the light and the colors, but with its folders. */
export const simplifySaved = (shot: IDataObject): IDataObject => ({
	...pick(shot, ['id']),
	...filmName(shot),
	...pick(shot, ['timecode', 'saved_at', 'folders', 'url', 'thumbnail_url']),
});

export const simplifyLine = (line: IDataObject): IDataObject => {
	const shot = (line.frame ?? {}) as IDataObject;
	return {
		...pick(line, ['text', 'time', 'end', 'timecode']),
		...filmName(line),
		shot_id: shot.id,
		// true: the film has no clean shot at that line, and shot_id opens nothing.
		placeholder: shot.placeholder === true,
		...pick(shot, ['url', 'thumbnail_url']),
	};
};

export const simplifyFilm = (film: IDataObject): IDataObject => {
	const stats = (film.stats ?? {}) as IDataObject;
	return {
		...pick(film, ['slug', 'title', 'year', 'directors', 'cinematographers', 'palette', 'url']),
		...pick(stats, ['average_shot_length', 'aspect', 'duration']),
	};
};
