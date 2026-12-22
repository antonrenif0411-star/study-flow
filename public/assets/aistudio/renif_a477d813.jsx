
import { useEffect, useState } from "react";
import "./App.css";
import AIPlanner from "./AIPlanner";

const API_URL = "http://localhost:3001/api/tasks";

const navItems = [
  { label: "Dashboard", icon: "⌂" },
  { label: "My Tasks", icon: "▤" },
  { label: "AI Planner", icon: "✧" },
];

function formatDate(date) {
  if (!date) return "No due date";

  return new Date(date + "T00:00:00").toLocaleDateString(
    "en-IN",
    { day: "numeric", month: "short" }
  );
}

function App() {
  const [tasks, setTasks] = useState([]);
  const [activePage, setActivePage] = useState("Dashboard");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [taskFilter, setTaskFilter] = useState("All");

  const [title, setTitle] = useState("");
  const [course, setCourse] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("Medium");

  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");

  useEffect(() => {
    async function loadTasks() {
      try {
        const response = await fetch(API_URL);

        if (!response.ok) {
          throw new Error("Could not load tasks");
        }

        const data = await response.json();
        setTasks(data);
        setApiError("");
      } catch (error) {
        console.error(error);
        setApiError(
          "Backend connection failed. Please start the backend server."
        );
      } finally {
        setLoading(false);
      }
    }

    loadTasks();
  }, []);

  const completedCount = tasks.filter(
    (task) => task.completed
  ).length;

  const pendingCount = tasks.length - completedCount;

  const progress = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0;

  const filteredTasks = tasks.filter((task) => {
    const text = (task.title + " " + task.course).toLowerCase();
    return text.includes(search.toLowerCase());
  });

  const visibleTasks = filteredTasks.filter((task) => {
    if (taskFilter === "Pending") return !task.completed;
    if (taskFilter === "Completed") return task.completed;
    return true;
  });

  async function toggleTask(id) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    try {
      setApiError("");

      const response = await fetch(`${API_URL}/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...task,
          completed: !task.completed,
        }),
      });

      if (!response.ok) {
        throw new Error("Could not update task");
      }

      const updatedTask = await response.json();

      setTasks((currentTasks) =>
        currentTasks.map((item) =>
          item.id === id ? updatedTask : item
        )
      );
    } catch (error) {
      console.error(error);
      setApiError("Could not update task. Check the backend server.");
    }
  }

  async function deleteTask(id) {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this task?"
    );

    if (!confirmDelete) return;

    try {
      setApiError("");

      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Could not delete task");
      }

      setTasks((currentTasks) =>
        currentTasks.filter((task) => task.id !== id)
      );
    } catch (error) {
      console.error(error);
      setApiError("Could not delete task. Check the backend server.");
    }
  }

  function editTask(task) {
    setTitle(task.title);
    setCourse(task.course);
    setDueDate(task.dueDate);
    setPriority(task.priority);
    setEditingTaskId(task.id);
    setShowForm(true);
  }

  function closeForm() {
    setTitle("");
    setCourse("");
    setDueDate("");
    setPriority("Medium");
    setEditingTaskId(null);
    setShowForm(false);
  }

  async function addTask(event) {
    event.preventDefault();

    if (!title.trim()) return;

    const taskDetails = {
      title: title.trim(),
      course: course.trim() || "General",
      dueDate,
      priority,
    };

    try {
      setApiError("");

      if (editingTaskId !== null) {
        const response = await fetch(
          `${API_URL}/${editingTaskId}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(taskDetails),
          }
        );

        if (!response.ok) {
          throw new Error("Could not update task");
        }

        const updatedTask = await response.json();

        setTasks((currentTasks) =>
          currentTasks.map((task) =>
            task.id === editingTaskId ? updatedTask : task
          )
        );
      } else {
        const response = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(taskDetails),
        });

        if (!response.ok) {
          throw new Error("Could not create task");
        }

        const newTask = await response.json();

        setTasks((currentTasks) => [newTask, ...currentTasks]);
      }

      closeForm();
    } catch (error) {
      console.error(error);
      setApiError("Could not save task. Check the backend server.");
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">S</div>
          <div>
            <h2>StudyFlow</h2>
            <p>STUDENT WORKSPACE</p>
          </div>
        </div>

        <p className="nav-heading">WORKSPACE</p>

        <nav className="nav-menu">
          {navItems.map((item) => (
            <button
              key={item.label}
              className={
                activePage === item.label
                  ? "nav-item active"
                  : "nav-item"
              }
              onClick={() => setActivePage(item.label)}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span>✦</span>
            <h3>Stay on track!</h3>
            <p>Small steps every day lead to big results.</p>
          </div>

          <div className="profile">
            <div className="profile-avatar">S</div>
            <div>
              <h4>Student</h4>
              <p>My Workspace</p>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> {activePage}
          </div>

          <div className="topbar-actions">
            <div className="search-box">
              <span>⌕</span>
              <input
                type="text"
                placeholder="Search tasks..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <div className="notification">♧</div>
            <div className="top-avatar">S</div>
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <p className="eyebrow">YOUR STUDY SPACE</p>

              <h1>
                {activePage === "Dashboard"
                  ? "Welcome back!"
                  : activePage}
              </h1>

              <p className="heading-description">
                Organize your work, manage your tasks and stay focused.
              </p>
            </div>

            {activePage !== "AI Planner" && (
              <button
                className="primary-button"
                onClick={() => {
                  closeForm();
                  setShowForm(true);
                }}
              >
                + Add New Task
              </button>
            )}
          </section>

          {apiError && (
            <p
              role="alert"
              style={{
                color: "#b42318",
                background: "#fff0ef",
                padding: "12px",
                borderRadius: "8px",
                marginBottom: "16px",
              }}
            >
              {apiError}
            </p>
          )}

          {activePage === "AI Planner" ? (
            <AIPlanner />
          ) : (
            <>
              {activePage === "Dashboard" && (
                <section className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-icon blue">▤</div>
                    <p>Total Tasks</p>
                    <h2>{tasks.length}</h2>
                    <span>All your tasks</span>
                  </div>

                  <div className="stat-card">
                    <div className="stat-icon orange">◷</div>
                    <p>Pending Tasks</p>
                    <h2>{pendingCount}</h2>
                    <span>Need your attention</span>
                  </div>

                  <div className="stat-card">
                    <div className="stat-icon green">✓</div>
                    <p>Completed Tasks</p>
                    <h2>{completedCount}</h2>
                    <span>Great progress!</span>
                  </div>

                  <div className="stat-card">
                    <div className="stat-icon purple">↗</div>
                    <p>Progress</p>
                    <h2>{progress}%</h2>
                    <span>Overall completion</span>
                  </div>
                </section>
              )}

              <section className="dashboard-grid">
                <div className="panel task-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>
                        {activePage === "Dashboard"
                          ? "Upcoming Tasks"
                          : "All My Tasks"}
                      </h2>
                      <p>Keep track of your academic work.</p>
                    </div>

                    <span className="task-count">
                      {visibleTasks.length} Tasks
                    </span>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      flexWrap: "wrap",
                      marginBottom: "20px",
                    }}
                  >
                    {["All", "Pending", "Completed"].map((filter) => (
                      <button
                        key={filter}
                        type="button"
                        onClick={() => setTaskFilter(filter)}
                        style={{
                          padding: "9px 16px",
                          borderRadius: "8px",
                          border: "1px solid #dce2ef",
                          cursor: "pointer",
                          background:
                            taskFilter === filter ? "#5269b5" : "#ffffff",
                          color:
                            taskFilter === filter ? "#ffffff" : "#526078",
                          fontWeight: "600",
                        }}
                      >
                        {filter === "All" ? "All Tasks" : filter}
                      </button>
                    ))}
                  </div>

                  <div className="task-list">
                    {loading ? (
                      <p className="empty-message">
                        Loading tasks...
                      </p>
                    ) : visibleTasks.length === 0 ? (
                      <p className="empty-message">
                        No tasks found. Add a new task to get started.
                      </p>
                    ) : (
                      visibleTasks.map((task) => (
                        <div className="task-row" key={task.id}>
                          <button
                            className={
                              task.completed
                                ? "task-check checked"
                                : "task-check"
                            }
                            onClick={() => toggleTask(task.id)}
                            aria-label="Toggle task completion"
                          >
                            {task.completed ? "✓" : ""}
                          </button>

                          <div className="task-info">
                            <h3
                              className={
                                task.completed ? "completed-title" : ""
                              }
                            >
                              {task.title}
                            </h3>
                            <p>{task.course}</p>
                          </div>

                          <span className="task-date">
                            {formatDate(task.dueDate)}
                          </span>

                          <span
                            className={
                              "priority " + task.priority.toLowerCase()
                            }
                          >
                            {task.priority}
                          </span>

                          <button
                            className="edit-button"
                            style={{
                              background: "#eef3ff",
                              color: "#4b65ad",
                              border: "none",
                              padding: "7px 10px",
                              borderRadius: "6px",
                              fontSize: "10px",
                              cursor: "pointer",
                            }}
                            onClick={() => editTask(task)}
                          >
                            Edit
                          </button>

                          <button
                            className="delete-button"
                            onClick={() => deleteTask(task.id)}
                          >
                            Delete
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <aside className="right-column">
                  <div className="ai-card">
                    <div className="ai-card-icon">✧</div>
                    <p>SMART PLANNER</p>
                    <h2>Study smarter, not harder.</h2>
                    <span>
                      Let AI break your big assignments into
                      smaller daily tasks.
                    </span>

                    <button
                      onClick={() => setActivePage("AI Planner")}
                    >
                      Explore AI Planner →
                    </button>
                  </div>

                  <div className="progress-panel">
                    <h3>Task Progress</h3>
                    <p>Your overall completion</p>

                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{ width: `${progress}%` }}
                      ></div>
                    </div>

                    <div className="progress-details">
                      <strong>{progress}% completed</strong>
                      <span>{pendingCount} remaining</span>
                    </div>
                  </div>
                </aside>
              </section>
            </>
          )}
        </div>
      </main>

      {showForm && (
        <div className="modal-overlay">
          <form className="task-form" onSubmit={addTask}>
            <div className="form-heading">
              <h2>
                {editingTaskId !== null ? "Edit Task" : "Add a New Task"}
              </h2>

              <button
                type="button"
                onClick={closeForm}
              >
                ×
              </button>
            </div>

            <label>Task Name</label>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Enter task name"
              required
            />

            <label>Subject / Course</label>
            <input
              value={course}
              onChange={(event) => setCourse(event.target.value)}
              placeholder="Enter subject"
            />

            <label>Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />

            <label>Priority</label>
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>

            <button className="primary-button submit-button" type="submit">
              {editingTaskId !== null ? "Update Task" : "Save Task"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
