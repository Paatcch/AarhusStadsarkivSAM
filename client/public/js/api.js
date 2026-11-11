// All kommunikation med serveren samles her.

const FALLBACK_USER = { name: 'Christian Jensen Kallensen' };

export async function getUser() {
    try {
        const res = await fetch('/api/user');
        if (!res.ok) throw new Error(res.statusText);
        return await res.json();
    } catch {
        return { ...FALLBACK_USER };
    }
}
