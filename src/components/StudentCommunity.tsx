import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ExternalLink,
  Heart,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  createCommunityPost,
  createPostReply,
  createStudyGroup,
  deleteCommunityPost,
  deleteStudyGroup,
  fetchCommunityPosts,
  fetchGroupMembers,
  fetchGroupMessages,
  fetchPostLikes,
  fetchPostReplies,
  fetchStudyGroups,
  joinStudyGroup,
  leaveStudyGroup,
  sendGroupMessage,
  togglePostLike,
} from "../studyFlowCloud";
import type {
  CommunityCategory,
  CommunityPost,
  CommunityReply,
  StudyGroup,
  StudyGroupMember,
  StudyGroupMessage,
} from "../types";

interface StudentCommunityProps {
  cloudUid: string | null;
  displayName: string;
}

export default function StudentCommunity({
  cloudUid,
  displayName,
}: StudentCommunityProps) {
  const [tab, setTab] = useState<"feed" | "groups">("feed");
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"All" | CommunityCategory>("All");

  // Likes & Replies state
  const [likesByPost, setLikesByPost] = useState<Record<string, string[]>>({});
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [repliesByPost, setRepliesByPost] = useState<Record<string, CommunityReply[]>>({});
  const [replyDraft, setReplyDraft] = useState("");

  // Post modal
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle] = useState("");
  const [postSubject, setPostSubject] = useState("");
  const [postCategory, setPostCategory] = useState<CommunityCategory>("Discussion");
  const [postContent, setPostContent] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [savingPost, setSavingPost] = useState(false);

  // Study Groups state
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupSubject, setGroupSubject] = useState("");
  const [groupDesc, setGroupDesc] = useState("");
  const [groupSchedule, setGroupSchedule] = useState("");
  const [savingGroup, setSavingGroup] = useState(false);

  const [selectedGroup, setSelectedGroup] = useState<StudyGroup | null>(null);
  const [groupMembers, setGroupMembers] = useState<StudyGroupMember[]>([]);
  const [groupMessages, setGroupMessages] = useState<StudyGroupMessage[]>([]);
  const [msgDraft, setMsgDraft] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!cloudUid) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const [postList, groupList] = await Promise.all([
          fetchCommunityPosts(),
          fetchStudyGroups(),
        ]);
        if (!active) return;
        setPosts(postList);
        setGroups(groupList);

        // Fetch likes counts for visible posts
        const entries = await Promise.all(
          postList.slice(0, 20).map(async (p) => {
            try {
              const likes = await fetchPostLikes(p.id);
              return [p.id, likes] as const;
            } catch {
              return [p.id, []] as const;
            }
          })
        );
        if (active) {
          setLikesByPost(Object.fromEntries(entries));
        }
      } catch (err) {
        console.error(err);
        if (active) setError("Could not load community data from Cloud.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [cloudUid]);

  const filteredPosts = useMemo(
    () =>
      posts.filter((p) => categoryFilter === "All" || p.category === categoryFilter),
    [posts, categoryFilter]
  );

  async function handleCreatePost(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !postTitle.trim() || !postContent.trim()) return;
    setSavingPost(true);
    setError("");
    try {
      const created = await createCommunityPost(cloudUid, displayName, {
        title: postTitle.trim(),
        subject: postSubject.trim() || "General",
        category: postCategory,
        content: postContent.trim(),
        resourceUrl: postUrl.trim(),
      });
      setPosts((prev) => [created, ...prev]);
      setLikesByPost((prev) => ({ ...prev, [created.id]: [] }));
      setPostTitle("");
      setPostSubject("");
      setPostContent("");
      setPostUrl("");
      setShowPostModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not publish post.");
    } finally {
      setSavingPost(false);
    }
  }

  async function handleDeletePost(id: string) {
    try {
      await deleteCommunityPost(id);
      setPosts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      console.error(err);
      setError("Could not delete post.");
    }
  }

  async function handleToggleLike(postId: string) {
    if (!cloudUid) return;
    const current = likesByPost[postId] || [];
    const liked = current.includes(cloudUid);
    try {
      await togglePostLike(postId, cloudUid, liked);
      setLikesByPost((prev) => ({
        ...prev,
        [postId]: liked
          ? current.filter((u) => u !== cloudUid)
          : [...current, cloudUid],
      }));
    } catch (err) {
      console.error(err);
    }
  }

  async function handleExpandPost(postId: string) {
    if (expandedPostId === postId) {
      setExpandedPostId(null);
      return;
    }
    setExpandedPostId(postId);
    if (!repliesByPost[postId]) {
      try {
        const list = await fetchPostReplies(postId);
        setRepliesByPost((prev) => ({ ...prev, [postId]: list }));
      } catch (err) {
        console.error(err);
      }
    }
  }

  async function handleSendReply(postId: string) {
    if (!cloudUid || !replyDraft.trim()) return;
    try {
      const created = await createPostReply(postId, cloudUid, displayName, replyDraft.trim());
      setRepliesByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] || []), created],
      }));
      setReplyDraft("");
    } catch (err) {
      console.error(err);
      setError("Could not post reply.");
    }
  }

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !groupName.trim()) return;
    setSavingGroup(true);
    setError("");
    try {
      const created = await createStudyGroup(cloudUid, displayName, {
        name: groupName.trim(),
        subject: groupSubject.trim() || "General",
        description: groupDesc.trim(),
        meetingSchedule: groupSchedule.trim(),
      });
      setGroups((prev) => [created, ...prev]);
      setGroupName("");
      setGroupSubject("");
      setGroupDesc("");
      setGroupSchedule("");
      setShowGroupModal(false);
    } catch (err) {
      console.error(err);
      setError("Could not create study group.");
    } finally {
      setSavingGroup(false);
    }
  }

  async function openGroupDetail(group: StudyGroup) {
    setSelectedGroup(group);
    try {
      const [mems, msgs] = await Promise.all([
        fetchGroupMembers(group.id),
        fetchGroupMessages(group.id),
      ]);
      setGroupMembers(mems);
      setGroupMessages(msgs);
    } catch (err) {
      console.error(err);
    }
  }

  async function handleJoinToggle(group: StudyGroup) {
    if (!cloudUid) return;
    const isMember = groupMembers.some((m) => m.memberId === cloudUid);
    try {
      if (isMember) {
        await leaveStudyGroup(group.id, cloudUid);
        setGroupMembers((prev) => prev.filter((m) => m.memberId !== cloudUid));
      } else {
        await joinStudyGroup(group.id, cloudUid, displayName);
        setGroupMembers((prev) => [
          ...prev,
          {
            memberId: cloudUid,
            displayName,
            role: "member",
            joinedAt: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      console.error(err);
      setError("Could not update membership.");
    }
  }

  async function handleSendGroupMessage(e: FormEvent) {
    e.preventDefault();
    if (!cloudUid || !selectedGroup || !msgDraft.trim()) return;
    try {
      const sent = await sendGroupMessage(
        selectedGroup.id,
        cloudUid,
        displayName,
        msgDraft.trim()
      );
      setGroupMessages((prev) => [...prev, sent]);
      setMsgDraft("");
    } catch (err) {
      console.error(err);
      setError("Could not send message.");
    }
  }

  async function handleDeleteGroup(groupId: string) {
    try {
      await deleteStudyGroup(groupId);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      if (selectedGroup?.id === groupId) setSelectedGroup(null);
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-1 dark:border-[#344B40] dark:bg-[#171C1B]">
          <button
            type="button"
            onClick={() => setTab("feed")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              tab === "feed"
                ? "bg-white text-[#16866A] shadow-xs dark:bg-[#222A28] dark:text-[#42C99A]"
                : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" /> Discussions & Resources
          </button>
          <button
            type="button"
            onClick={() => setTab("groups")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              tab === "groups"
                ? "bg-white text-[#16866A] shadow-xs dark:bg-[#222A28] dark:text-[#42C99A]"
                : "text-[#5D6B67] hover:text-[#252B2A] dark:text-[#9DB0AA] dark:hover:text-[#F1F4F2]"
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Study Groups ({groups.length})
          </button>
        </div>

        {tab === "feed" ? (
          <button
            type="button"
            onClick={() => setShowPostModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" /> Share Post
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowGroupModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#16866A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" /> Create Study Group
          </button>
        )}
      </div>

      {tab === "feed" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(["All", "Resource", "Discussion", "Question", "Tip"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  categoryFilter === cat
                    ? "bg-[#16866A] text-white dark:bg-[#42C99A] dark:text-[#171C1B]"
                    : "border border-[#DCEBE2] bg-white text-[#5D6B67] hover:bg-[#DCEBE2]/45 hover:text-[#252B2A] dark:border-[#344B40] dark:bg-[#222A28] dark:text-[#9DB0AA] dark:hover:bg-[#344B40]/60 dark:hover:text-[#F1F4F2]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[0, 1].map((i) => (
                <div key={i} className="h-36 animate-pulse rounded-3xl bg-[#DCEBE2]/60 dark:bg-[#344B40]/40" />
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="frosted-panel rounded-3xl p-12 text-center">
              <MessageSquare className="mx-auto h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
              <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                No community posts yet
              </p>
              <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                Share a study resource, tip, or start an academic discussion with peers.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPosts.map((post) => {
                const likes = likesByPost[post.id] || [];
                const liked = cloudUid ? likes.includes(cloudUid) : false;
                const replies = repliesByPost[post.id] || [];
                const isExpanded = expandedPostId === post.id;
                return (
                  <article
                    key={post.id}
                    className="frosted-panel rounded-3xl p-6"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                          {post.category} · {post.subject} · {post.authorName}
                        </p>
                        <h3 className="mt-1 text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                          {post.title}
                        </h3>
                      </div>
                      {post.authorId === cloudUid && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          aria-label="Delete post"
                          className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#5D6B67] dark:text-[#9DB0AA]">
                      {post.content}
                    </p>

                    {post.resourceUrl && /^https?:\/\//i.test(post.resourceUrl) && (
                      <a
                        href={post.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#DCEBE2]/70 px-3 py-1.5 text-xs font-semibold text-[#16866A] hover:bg-[#DCEBE2] dark:bg-[#344B40]/70 dark:text-[#42C99A] dark:hover:bg-[#344B40]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open Shared Resource
                      </a>
                    )}

                    <div className="mt-4 flex items-center gap-4 border-t border-[#DCEBE2] pt-3 dark:border-[#344B40]">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                          liked ? "text-rose-600 dark:text-rose-400" : "text-[#5D6B67] hover:text-rose-600 dark:text-[#9DB0AA] dark:hover:text-rose-400"
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${liked ? "fill-rose-500 text-rose-500" : ""}`} />
                        <span className="tabular-nums">{likes.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExpandPost(post.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5D6B67] hover:text-[#16866A] dark:text-[#9DB0AA] dark:hover:text-[#42C99A]"
                      >
                        <MessageSquare className="h-4 w-4" />
                        {isExpanded ? "Hide Replies" : "Replies"}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 space-y-3 border-t border-[#DCEBE2] pt-4 dark:border-[#344B40]">
                        {replies.length === 0 ? (
                          <p className="text-xs text-[#5D6B67] dark:text-[#9DB0AA]">No replies yet. Be the first to respond!</p>
                        ) : (
                          replies.map((rep) => (
                            <div key={rep.id} className="rounded-2xl bg-[#F7F8F5] p-3 border border-[#DCEBE2] dark:border-[#344B40] dark:bg-[#171C1B]">
                              <p className="text-[11px] font-semibold text-[#16866A] dark:text-[#42C99A]">
                                {rep.authorName}
                              </p>
                              <p className="mt-0.5 text-xs text-[#252B2A] dark:text-[#F1F4F2]">{rep.content}</p>
                            </div>
                          ))
                        )}
                        <div className="flex gap-2">
                          <input
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSendReply(post.id);
                              }
                            }}
                            placeholder="Write a helpful reply..."
                            className="flex-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3 py-2 text-xs text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSendReply(post.id)}
                            className="rounded-xl bg-[#16866A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                          >
                            Reply
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {groups.length === 0 ? (
              <div className="frosted-panel rounded-3xl p-10 text-center">
                <Users className="mx-auto h-7 w-7 text-[#16866A] dark:text-[#42C99A]" />
                <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  No study groups yet
                </p>
                <p className="mt-1 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                  Create a subject-based group and invite classmates.
                </p>
              </div>
            ) : (
              groups.map((grp) => {
                const active = selectedGroup?.id === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => openGroupDetail(grp)}
                    className={`w-full rounded-3xl border p-5 text-left transition-all ${
                      active
                        ? "border-[#16866A] bg-[#DCEBE2]/65 shadow-sm dark:border-[#42C99A] dark:bg-[#344B40]/65"
                        : "frosted-panel hover:border-[#16866A]/45 dark:hover:border-[#42C99A]/45"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                      {grp.subject} · Led by {grp.ownerName}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                      {grp.name}
                    </h3>
                    {grp.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                        {grp.description}
                      </p>
                    )}
                    {grp.meetingSchedule && (
                      <p className="mt-2 text-[11px] font-medium text-[#9C7A2F] dark:text-[#D5B46A]">
                        Meets: {grp.meetingSchedule}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7">
            {!selectedGroup ? (
              <div className="frosted-panel flex h-72 flex-col items-center justify-center rounded-3xl p-8 text-center">
                <Users className="h-8 w-8 text-[#16866A] dark:text-[#42C99A]" />
                <p className="mt-2 text-sm font-semibold text-[#252B2A] dark:text-[#F1F4F2]">
                  Select a study group to view members & chat
                </p>
              </div>
            ) : (
              <div className="frosted-panel flex flex-col rounded-3xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCEBE2] pb-4 dark:border-[#344B40]">
                  <div>
                    <p className="text-xs font-semibold text-[#16866A] dark:text-[#42C99A]">
                      {selectedGroup.subject} · {groupMembers.length} members
                    </p>
                    <h3 className="mt-0.5 text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                      {selectedGroup.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleJoinToggle(selectedGroup)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {groupMembers.some((m) => m.memberId === cloudUid) ? "Leave" : "Join Group"}
                    </button>
                    {selectedGroup.ownerId === cloudUid && (
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(selectedGroup.id)}
                        aria-label="Delete group"
                        className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="my-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {groupMessages.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                      No messages yet. Start the discussion!
                    </p>
                  ) : (
                    groupMessages.map((m) => (
                      <div key={m.id} className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] p-3 dark:border-[#344B40] dark:bg-[#171C1B]">
                        <p className="text-[11px] font-semibold text-[#16866A] dark:text-[#42C99A]">
                          {m.authorName}
                        </p>
                        <p className="mt-0.5 text-sm text-[#252B2A] dark:text-[#F1F4F2]">{m.text}</p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendGroupMessage} className="flex gap-2">
                  <input
                    value={msgDraft}
                    onChange={(e) => setMsgDraft(e.target.value)}
                    placeholder="Send a message to the study group..."
                    className="flex-1 rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16866A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#126F57] dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]"
                  >
                    <Send className="h-3.5 w-3.5" /> Send
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Post Modal */}
      {showPostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252B2A]/45 p-4 backdrop-blur-xs dark:bg-black/75">
          <div className="w-full max-w-md rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Share with Community</h3>
              <button type="button" onClick={() => setShowPostModal(false)} className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePost} className="space-y-3.5">
              <input
                required
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Post title"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={postSubject}
                  onChange={(e) => setPostSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
                />
                <select
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value as CommunityCategory)}
                  className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:focus:border-[#42C99A]"
                >
                  <option value="Discussion">Discussion</option>
                  <option value="Resource">Resource</option>
                  <option value="Question">Question</option>
                  <option value="Tip">Tip</option>
                </select>
              </div>
              <textarea
                required
                rows={4}
                value={postContent}
                onChange={(e) => setPostContent(e.target.value)}
                placeholder="Write your question, study tip, or resource notes..."
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
              <input
                type="url"
                value={postUrl}
                onChange={(e) => setPostUrl(e.target.value)}
                placeholder="Optional resource link (https://...)"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPostModal(false)} className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]">
                  Cancel
                </button>
                <button type="submit" disabled={savingPost} className="rounded-xl bg-[#16866A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#126F57] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]">
                  {savingPost ? "Posting..." : "Publish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showGroupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#252B2A]/45 p-4 backdrop-blur-xs dark:bg-black/75">
          <div className="w-full max-w-md rounded-3xl border border-[#DCEBE2] bg-white p-6 shadow-2xl dark:border-[#344B40] dark:bg-[#222A28]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">Create Study Group</h3>
              <button type="button" onClick={() => setShowGroupModal(false)} className="rounded-lg p-1.5 text-[#5D6B67] hover:bg-[#F7F8F5] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateGroup} className="space-y-3.5">
              <input
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group name (e.g. DSA Night Owls)"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
              <input
                required
                value={groupSubject}
                onChange={(e) => setGroupSubject(e.target.value)}
                placeholder="Subject (e.g. Data Structures)"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
              <input
                value={groupSchedule}
                onChange={(e) => setGroupSchedule(e.target.value)}
                placeholder="Meeting schedule (e.g. Tue & Thu 7 PM)"
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
              <textarea
                rows={3}
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Group focus, goals, and topics..."
                className="w-full rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] px-3.5 py-2.5 text-sm text-[#252B2A] placeholder:text-[#8E9B97] focus:border-[#16866A] focus:outline-none dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2] dark:placeholder:text-[#6E817B] dark:focus:border-[#42C99A]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowGroupModal(false)} className="rounded-xl border border-[#DCEBE2] px-4 py-2 text-xs font-semibold text-[#5D6B67] hover:bg-[#F7F8F5] dark:border-[#344B40] dark:text-[#9DB0AA] dark:hover:bg-[#171C1B] dark:hover:text-[#F1F4F2]">
                  Cancel
                </button>
                <button type="submit" disabled={savingGroup} className="rounded-xl bg-[#16866A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#126F57] disabled:opacity-60 dark:bg-[#42C99A] dark:text-[#171C1B] dark:hover:bg-[#36B589]">
                  {savingGroup ? "Creating..." : "Create Group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
