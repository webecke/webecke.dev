import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** The bar across the top: the app's name, who's signed in, and Sign out. */
import { useUser } from '@webecke/sdk/react';
import { Avatar, Button, cn } from '@webecke/ui';
import { LogOut } from 'lucide-react';
import { Tent } from './Carnival';
import { Link } from '../router';
/** `wide`: as wide as a page in a wide Container (the games list). */
export function Header({ appName, wide }) {
    const { user, logout } = useUser();
    return (_jsx("header", { className: "bg-header text-header-foreground border-header-line border-b-[3px] pt-[env(safe-area-inset-top)]", children: _jsxs("div", { className: cn('mx-auto flex h-14 items-center gap-3 px-4 sm:px-6', wide ? 'max-w-5xl' : 'max-w-2xl'), children: [_jsx("h1", { className: "truncate text-lg font-bold", children: _jsxs(Link, { href: "/", className: "flex items-center gap-2 rounded-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none", children: [_jsx("span", { className: "flex size-9 items-center justify-center rounded-full bg-[#fff3e0] shadow-sm", children: _jsx(Tent, { className: "size-7" }) }), appName] }) }), user && (_jsxs("div", { className: "ml-auto flex shrink-0 items-center gap-1", children: [_jsx("a", { href: "https://account.webecke.dev", "aria-label": "Your account and apps", className: "rounded-full p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none", children: _jsx(Avatar, { name: user.name, src: user.picture, className: "size-8" }) }), _jsxs(Button, { variant: "ghost", className: "px-3 text-current hover:bg-white/15 hover:text-current", onClick: () => logout('/'), "aria-label": "Sign out", children: [_jsx(LogOut, {}), _jsx("span", { className: "hidden sm:inline", children: "Sign out" })] })] }))] }) }));
}
