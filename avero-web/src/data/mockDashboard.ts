export type DailyViewsPoint = {
  day: string;
  views: number;
};

export type BusinessDashboardMetrics = {
  profileViews: number;
  addedToTrips: number;
  interestMatches: number;
  weeklyViews: DailyViewsPoint[];
};

export const MOCK_DASHBOARD_METRICS: BusinessDashboardMetrics = {
  profileViews: 342,
  addedToTrips: 27,
  interestMatches: 64,
  weeklyViews: [
    { day: "Mon", views: 38 },
    { day: "Tue", views: 45 },
    { day: "Wed", views: 41 },
    { day: "Thu", views: 56 },
    { day: "Fri", views: 62 },
    { day: "Sat", views: 54 },
    { day: "Sun", views: 46 },
  ],
};
