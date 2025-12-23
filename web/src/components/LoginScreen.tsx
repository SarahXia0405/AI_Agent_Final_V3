// web/src/components/LoginScreen.tsx
import React, { useState } from 'react';
import { Button } from './ui/button';
import clareAvatar from '../assets/dfe44dab3ad8cd93953eac4a3e68bd1a5f999653.png';

type Props = {
  onLogin: (user: { name: string; email: string }) => void;
};

export function LoginScreen({ onLogin }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  const canSubmit = name.trim() && email.trim();

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-sm p-8">
        <div className="flex flex-col items-center gap-4 mb-6">
          <img src={clareAvatar} className="w-16 h-16" alt="Clare" />
          <div className="text-center">
            <div className="text-2xl font-semibold">Welcome to Clare</div>
            <div className="text-muted-foreground">
              Your AI teaching assistant for personalized learning
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <input
            className="w-full rounded-xl border border-border bg-background px-4 py-3 outline-none"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="w-full rounded-xl border border-border bg-background px-4 py-3 outline-none"
            placeholder="Email (used as ID)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button
            className="w-full h-12 rounded-xl"
            disabled={!canSubmit}
            onClick={() => onLogin({ name: name.trim(), email: email.trim() })}
          >
            Sign In
          </Button>
        </div>
      </div>
    </div>
  );
}
