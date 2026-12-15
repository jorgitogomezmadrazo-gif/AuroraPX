export type ScramjetVersion = 'v3' | 'v2';

// The Proxy Version setting. Both versions are always selectable. With no
// saved choice, v3 (the continuous build in vendor/) is the default, but only
// when its files are actually present; otherwise the default is 2.1.0 so the
// proxy does not wait on files that are missing. An explicit choice is kept.
export function selectedScramjetVersion(
	stored: unknown,
	v3Available = true
): ScramjetVersion {
	if (stored === 'v2' || stored === 'v3') return stored;
	return v3Available ? 'v3' : 'v2';
}

// Only the default is left unsaved, like every other setting here.
export function scramjetVersionStored(
	version: ScramjetVersion,
	v3Available = true
): string | null {
	return version === (v3Available ? 'v3' : 'v2') ? null : version;
}
