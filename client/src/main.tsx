import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { AppShell } from "./AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { LibraryPage } from "./pages/LibraryPage";
import { NewBookPage } from "./pages/NewBookPage";
import { BookPage } from "./pages/BookPage";
import { ReviewPage } from "./pages/ReviewPage";
import { ReadPage } from "./pages/ReadPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ProjectsPage } from "./pages/ProjectsPage";
import { ArticlesPage } from "./pages/ArticlesPage";
import { ExercisesPage } from "./pages/ExercisesPage";
import { ArticlePage } from "./pages/ArticlePage";
import { ArticleReadPage } from "./pages/ArticleReadPage";
import { CoursesPage } from "./pages/CoursesPage";
import { CoursePage } from "./pages/CoursePage";
import { FollowAlongsPage } from "./pages/FollowAlongsPage";
import { FollowAlongPage } from "./pages/FollowAlongPage";
import { VideosPage } from "./pages/VideosPage";
import { VideoPage } from "./pages/VideoPage";
import { VideoWatchPage } from "./pages/VideoWatchPage";
import { WorkshopPage } from "./pages/WorkshopPage";
import { WorkshopBoardPage } from "./pages/WorkshopBoardPage";
import "./styles.css";

const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "library", element: <LibraryPage /> },
      { path: "library/new", element: <NewBookPage /> },
      { path: "books/:id", element: <BookPage /> },
      { path: "books/:id/read", element: <ReadPage /> },
      { path: "review/:chapterId", element: <ReviewPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "projects", element: <ProjectsPage /> },
      { path: "articles", element: <ArticlesPage /> },
      { path: "exercises", element: <ExercisesPage /> },
      { path: "articles/:id", element: <ArticlePage /> },
      { path: "articles/:id/read", element: <ArticleReadPage /> },
      { path: "courses", element: <CoursesPage /> },
      { path: "courses/:id", element: <CoursePage /> },
      { path: "follow-alongs", element: <FollowAlongsPage /> },
      { path: "follow-alongs/:id", element: <FollowAlongPage /> },
      { path: "videos", element: <VideosPage /> },
      { path: "videos/:id", element: <VideoPage /> },
      { path: "videos/:id/watch", element: <VideoWatchPage /> },
      { path: "workshop", element: <WorkshopPage /> },
      { path: "workshop/:id", element: <WorkshopBoardPage /> },
    ],
  },
]);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
