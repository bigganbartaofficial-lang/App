import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  ExternalLink,
  Film,
  Flag,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Play,
  Send,
  Square,
  Video,
} from 'lucide-react';
import {
  ChatMessage,
  Conversation,
  PlayerProfile,
  TeamProfile,
} from '../types/esports';
import {
  formatRelativeTime,
  getConvId,
  markConversationSeen,
  openOrCreateConversation,
  sendChatMessage,
  setTypingIndicator,
  subscribeMessages,
  submitReport,
  toggleBlockConversation,
  toMillis,
} from '../lib/esportsService';
import { uploadMediaFile } from '../lib/upload';
import { MediaAvatar } from './MediaAvatar';
import { SmartVideo } from './SmartVideo';

interface MessagesViewProps {
  currentUid: string;
  myName: string;
  myAvatar?: string;
  myRole: string;
  conversations: Conversation[];
  activeConvId: string | null;
  onSelectConv: (convId: string | null) => void;
  playersByUid: Record<string, PlayerProfile>;
  teams: TeamProfile[];
  onOpenSharedPost?: (postId: string, postKind?: string, mediaType?: string) => void;
  onBack?: () => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUid,
  myName,
  myAvatar,
  myRole,
  conversations,
  activeConvId,
  onSelectConv,
  playersByUid,
  teams,
  onOpenSharedPost,
  onBack,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [error, setError] = useState('');
  const [showDirectory, setShowDirectory] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeConv = conversations.find((c) => c.convId === activeConvId) || null;

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    return subscribeMessages(activeConvId, currentUid, setMessages);
  }, [activeConvId, currentUid]);

  useEffect(() => {
    if (activeConv && messages.length > 0) {
      markConversationSeen(activeConv, currentUid, messages);
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv, messages, currentUid]);

  const getOtherParticipant = (conv: Conversation) => {
    const isMeA = conv.participantA === currentUid;
    const otherUid = isMeA ? conv.participantB : conv.participantA;
    const meta = isMeA ? conv.participantBMeta : conv.participantAMeta;
    const livePlayer = playersByUid[otherUid];
    return {
      uid: otherUid,
      name: livePlayer?.ign || meta?.name || 'Esports Contact',
      avatar: livePlayer?.avatarUrl || meta?.avatar,
      role: livePlayer?.preferredRole || meta?.role || 'Member',
      isOnline: livePlayer?.onlineStatus === 'online',
      unreadCount: isMeA ? conv.unreadForA : conv.unreadForB,
    };
  };

  const handleTyping = (val: string) => {
    setText(val);
    if (!activeConv) return;
    setTypingIndicator(activeConv.convId, currentUid, val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      setTypingIndicator(activeConv.convId, currentUid, false);
    }, 2500);
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !text.trim() || sending) return;
    setError('');
    setSending(true);
    try {
      await sendChatMessage({
        conv: activeConv,
        senderUid: currentUid,
        senderName: myName,
        senderAvatar: myAvatar,
        mediaType: 'text',
        text,
      });
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleUploadMedia = async (file: File | undefined) => {
    if (!file || !activeConv) return;
    setError('');
    setUploading(true);
    try {
      const res = await uploadMediaFile(file, file.name);
      const mediaType = res.mimeType.startsWith('video/') ? 'video' : 'image';
      await sendChatMessage({
        conv: activeConv,
        senderUid: currentUid,
        senderName: myName,
        senderAvatar: myAvatar,
        mediaType,
        mediaUrl: res.url,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const startVoiceRecording = async () => {
    if (!activeConv || recording) return;
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0 && activeConv) {
          setUploading(true);
          try {
            const res = await uploadMediaFile(blob, `voice_${Date.now()}.webm`);
            await sendChatMessage({
              conv: activeConv,
              senderUid: currentUid,
              senderName: myName,
              senderAvatar: myAvatar,
              mediaType: 'voice',
              mediaUrl: res.url,
              voiceDurationSec: Math.max(1, recordSeconds),
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Voice upload failed.');
          } finally {
            setUploading(false);
          }
        }
        setRecordSeconds(0);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError('Microphone permission is required for voice messages.');
    }
  };

  const stopVoiceRecording = () => {
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const startChatWith = async (otherUid: string, name: string, avatar?: string, role?: string) => {
    if (otherUid === currentUid) return;
    const convId = await openOrCreateConversation({
      myUid: currentUid,
      myMeta: { name: myName, avatar: myAvatar, role: myRole },
      otherUid,
      otherMeta: { name, avatar, role },
      existingConv: conversations.find((c) => c.convId === getConvId(currentUid, otherUid)),
    });
    setShowDirectory(false);
    onSelectConv(convId);
  };

  const otherInfo = activeConv ? getOtherParticipant(activeConv) : null;
  const isBlocked = Boolean(activeConv?.blockedBy && activeConv.blockedBy.length > 0);
  const blockedByMe = Boolean(activeConv?.blockedBy?.includes(currentUid));
  const isOtherTyping =
    activeConv &&
    otherInfo &&
    activeConv.typingUid === otherInfo.uid &&
    Date.now() - toMillis(activeConv.typingAt) < 8000;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[72vh]">
      {/* Inbox List */}
      <aside
        className={`lg:col-span-4 rounded-2xl glass-panel flex flex-col overflow-hidden ${
          activeConv ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2 bg-white/[0.02]">
          <div className="flex items-center gap-2.5 min-w-0">
            {(showDirectory || onBack) && (
              <button
                type="button"
                onClick={() => (showDirectory ? setShowDirectory(false) : onBack?.())}
                aria-label={showDirectory ? 'Back to inbox' : 'Go back'}
                className="glass-control min-h-[38px] min-w-[38px] px-2.5 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center justify-center gap-1 shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-violet-300" />
              </button>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-white truncate">
                {showDirectory ? 'New Chat' : 'Messages'}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {showDirectory ? 'Select player or team manager' : 'Real-time 1-on-1 scouting chat'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowDirectory((v) => !v)}
            className="min-h-[38px] px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white shrink-0 shadow-[0_6px_18px_-6px_rgba(124,58,237,0.6)]"
          >
            {showDirectory ? 'Inbox' : '+ New Chat'}
          </button>
        </div>

        {showDirectory ? (
          <div className="p-3 space-y-2 overflow-y-auto max-h-[60vh]">
            <p className="text-xs font-medium text-slate-400 px-1">Players & Team Managers</p>
            {Object.values(playersByUid)
              .filter((p) => p.uid !== currentUid)
              .map((p) => (
                <button
                  key={p.uid}
                  type="button"
                  onClick={() => startChatWith(p.uid, p.ign, p.avatarUrl, p.preferredRole)}
                  className="w-full min-h-[56px] p-2.5 rounded-xl hover:bg-white/[0.05] flex items-center gap-3 text-left"
                >
                  <MediaAvatar src={p.avatarUrl} alt={p.ign} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{p.ign}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {p.primaryGame} · {p.preferredRole}
                    </p>
                  </div>
                </button>
              ))}
            {teams
              .filter((t) => t.managerUid !== currentUid)
              .map((t) => (
                <button
                  key={t.teamId}
                  type="button"
                  onClick={() => startChatWith(t.managerUid, t.managerName, t.logoUrl, `${t.teamName} Manager`)}
                  className="w-full min-h-[56px] p-2.5 rounded-xl hover:bg-white/[0.05] flex items-center gap-3 text-left"
                >
                  <MediaAvatar src={t.logoUrl} alt={t.teamName} size="sm" variant="team" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{t.managerName}</p>
                    <p className="text-xs text-sky-400 truncate">Manager · {t.teamName}</p>
                  </div>
                </button>
              ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-8 text-center space-y-3 my-auto">
            <p className="font-display text-base font-semibold text-white">No conversations yet</p>
            <p className="text-xs text-slate-400">
              Start a direct chat with any player or team manager to discuss tryouts.
            </p>
            <button
              type="button"
              onClick={() => setShowDirectory(true)}
              className="min-h-[42px] px-4 rounded-xl bg-violet-600 text-xs font-semibold text-white"
            >
              Browse Contacts
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] overflow-y-auto">
            {conversations.map((conv) => {
              const other = getOtherParticipant(conv);
              const selected = conv.convId === activeConvId;
              return (
                <button
                  key={conv.convId}
                  type="button"
                  onClick={() => onSelectConv(conv.convId)}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors ${
                    selected ? 'bg-violet-600/15' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <MediaAvatar src={other.avatar} alt={other.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">{other.name}</span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {formatRelativeTime(conv.lastMessageAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-slate-400 truncate">
                        {conv.lastMessageText || 'Start chatting'}
                      </p>
                      {other.unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-violet-600 text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0">
                          {other.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </aside>

      {/* Active Chat Room */}
      <section
        className={`lg:col-span-8 rounded-2xl glass-panel flex flex-col overflow-hidden ${
          activeConv ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {!activeConv || !otherInfo ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <p className="font-display text-lg font-semibold text-white">Select a Conversation</p>
            <p className="text-sm text-slate-400 max-w-sm">
              Send text, images, highlight videos, and voice notes with instant delivery & read receipts.
            </p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="p-3.5 sm:p-4 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectConv(null)}
                  aria-label="Back to inbox"
                  className="glass-control min-h-[38px] px-2.5 flex items-center justify-center gap-1 rounded-xl text-xs font-semibold text-slate-100 shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 text-violet-300" />
                  <span className="hidden sm:inline">Back</span>
                </button>
                <MediaAvatar src={otherInfo.avatar} alt={otherInfo.name} size="sm" />
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-white truncate">{otherInfo.name}</h3>
                  <p className="text-xs text-slate-400 truncate">
                    {isOtherTyping
                      ? 'Typing...'
                      : `${otherInfo.role} · ${otherInfo.isOnline ? 'Online' : 'Offline'}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleBlockConversation(activeConv, currentUid)}
                  className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
                    blockedByMe
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-white/[0.03] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{blockedByMe ? 'Unblock' : 'Block'}</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await submitReport({
                      reporterUid: currentUid,
                      targetType: 'user',
                      targetId: otherInfo.uid,
                      reason: 'Reported from direct chat',
                    });
                    setReportDone(true);
                    setTimeout(() => setReportDone(false), 2500);
                  }}
                  aria-label="Report user"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white/[0.03] border border-white/10 text-slate-400 hover:text-rose-400 flex items-center justify-center"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {reportDone && (
              <div className="bg-emerald-500/15 px-4 py-2 text-xs text-emerald-300 border-b border-emerald-500/20">
                User reported to moderation team.
              </div>
            )}

            {/* Message Feed */}
            <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[54vh] min-h-[320px]">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No messages yet. Say hello to {otherInfo.name}!
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderUid === currentUid;
                  const sp = msg.sharedPost;
                  const isSharedReel =
                    sp?.postKind === 'reel' ||
                    sp?.postKind === 'video' ||
                    sp?.mediaType === 'video';
                  const legacyPostMatch =
                    !sp && msg.text ? msg.text.match(/[?&]post=([a-zA-Z0-9_-]+)/) : null;

                  return (
                    <div
                      key={msg.messageId}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[84%] sm:max-w-[72%] rounded-2xl ${
                          sp ? 'p-2' : 'px-3.5 py-2.5'
                        } space-y-2 ${
                          isMine
                            ? 'bg-gradient-to-br from-violet-600 to-indigo-600 text-white rounded-br-sm shadow-[0_8px_22px_-8px_rgba(124,58,237,0.65)]'
                            : 'glass-surface text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        {sp && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenSharedPost?.(sp.postId, sp.postKind, sp.mediaType)
                            }
                            className="w-64 sm:w-72 max-w-full rounded-xl overflow-hidden bg-[#080C16]/85 border border-white/15 hover:border-violet-400/60 text-left transition-all group block"
                          >
                            {sp.mediaUrl && (
                              <div className="relative h-36 bg-black overflow-hidden">
                                {sp.mediaType === 'video' ? (
                                  <video
                                    src={sp.mediaUrl}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform"
                                  />
                                ) : (
                                  <img
                                    src={sp.mediaUrl}
                                    alt={sp.title || sp.authorName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform"
                                  />
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                                {isSharedReel && (
                                  <div className="absolute inset-0 flex items-center justify-center">
                                    <span className="w-11 h-11 rounded-full bg-black/70 border border-white/25 backdrop-blur-sm flex items-center justify-center text-white group-hover:bg-violet-600 transition-colors">
                                      <Play className="w-5 h-5 fill-white ml-0.5" />
                                    </span>
                                  </div>
                                )}
                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 border border-white/15 text-[10px] font-semibold text-white flex items-center gap-1">
                                  {isSharedReel ? (
                                    <>
                                      <Film className="w-3 h-3 text-violet-300" />
                                      <span>Reel · Tap to Play</span>
                                    </>
                                  ) : (
                                    <>
                                      <ExternalLink className="w-3 h-3 text-sky-300" />
                                      <span>Post · Tap to View</span>
                                    </>
                                  )}
                                </span>
                              </div>
                            )}

                            <div className="p-3 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <MediaAvatar src={sp.authorAvatar} alt={sp.authorName} size="xs" />
                                  <span className="text-xs font-semibold text-white truncate">
                                    {sp.authorName}
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-400 shrink-0">
                                  {sp.game}
                                </span>
                              </div>
                              {sp.title && (
                                <p className="text-xs font-bold text-violet-200 line-clamp-1">
                                  {sp.title}
                                </p>
                              )}
                              {sp.content && (
                                <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                                  {sp.content}
                                </p>
                              )}
                              {!sp.mediaUrl && (
                                <div className="pt-1 flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
                                  {isSharedReel ? (
                                    <>
                                      <Play className="w-3.5 h-3.5" />
                                      <span>Tap to play reel</span>
                                    </>
                                  ) : (
                                    <>
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      <span>Tap to view post</span>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                          </button>
                        )}
                        {msg.mediaType === 'image' && msg.mediaUrl && (
                          <img
                            src={msg.mediaUrl}
                            alt="Shared attachment"
                            referrerPolicy="no-referrer"
                            className="rounded-xl max-h-60 object-cover"
                          />
                        )}
                        {msg.mediaType === 'video' && msg.mediaUrl && (
                          <SmartVideo src={msg.mediaUrl} controls playsInline className="rounded-xl max-h-60" />
                        )}
                        {msg.mediaType === 'voice' && msg.mediaUrl && (
                          <div className="space-y-1">
                            <audio src={msg.mediaUrl} controls className="max-w-[230px] h-9" />
                            {msg.voiceDurationSec !== undefined && (
                              <p className="text-[11px] opacity-80 font-mono tabular-nums">
                                Voice · {msg.voiceDurationSec}s
                              </p>
                            )}
                          </div>
                        )}
                        {msg.text && <p className="text-sm leading-relaxed break-words">{msg.text}</p>}
                        {legacyPostMatch?.[1] && onOpenSharedPost && (
                          <button
                            type="button"
                            onClick={() => onOpenSharedPost(legacyPostMatch[1])}
                            className="w-full min-h-[36px] px-3 rounded-xl bg-black/35 hover:bg-black/55 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open Shared Post
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1 mt-1 text-[10px] text-slate-500">
                        <span>{formatRelativeTime(msg.createdAt)}</span>
                        {isMine && (
                          msg.status === 'seen' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                          ) : msg.status === 'delivered' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-slate-500" />
                          )
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {error && (
              <div className="px-4 py-2 bg-rose-500/10 border-t border-rose-500/20 text-xs text-rose-300">
                {error}
              </div>
            )}

            {/* Composer */}
            {isBlocked ? (
              <div className="p-4 border-t border-white/10 text-center text-xs text-slate-400">
                This conversation is blocked. {blockedByMe ? 'Unblock to resume messaging.' : 'You cannot send messages here.'}
              </div>
            ) : (
              <form onSubmit={handleSendText} className="p-3 border-t border-white/10 bg-white/[0.02] flex items-center gap-2">
                <label
                  title="Share image or video"
                  className="glass-control min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-slate-300 cursor-pointer shrink-0"
                >
                  {uploading ? (
                    <Paperclip className="w-4 h-4 animate-spin text-violet-400" />
                  ) : (
                    <ImageIcon className="w-4 h-4" />
                  )}
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => handleUploadMedia(e.target.files?.[0])}
                  />
                </label>

                <label
                  title="Share video clip"
                  className="hidden sm:flex glass-control min-h-[42px] min-w-[42px] rounded-xl items-center justify-center text-slate-300 cursor-pointer shrink-0"
                >
                  <Video className="w-4 h-4" />
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(e) => handleUploadMedia(e.target.files?.[0])}
                  />
                </label>

                {!recording ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    title="Record voice message"
                    className="glass-control min-h-[42px] min-w-[42px] rounded-xl hover:border-rose-500/40 flex items-center justify-center text-slate-300 hover:text-rose-400 shrink-0"
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="min-h-[42px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">{recordSeconds}s</span>
                  </button>
                )}

                <input
                  value={text}
                  onChange={(e) => handleTyping(e.target.value)}
                  maxLength={2000}
                  placeholder="Write a message..."
                  className="flex-1 min-h-[42px] rounded-xl bg-[#080C16]/80 border border-white/10 px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                />

                <button
                  type="submit"
                  disabled={sending || !text.trim()}
                  aria-label="Send message"
                  className="min-h-[42px] min-w-[44px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-[0_6px_18px_-6px_rgba(124,58,237,0.6)]"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
};
