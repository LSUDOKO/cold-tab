import React from 'react';
import ForgeReconciler, { Spinner, useProductContext } from '@forge/react';
import { Admin } from './admin';
import { Hub } from './hub';
import { ContextView, Panel } from './panel';

const SCREENS = { 'jira:issuePanel': Panel, 'jira:issueContext': ContextView, 'jira:globalPage': Hub, 'jira:adminPage': Admin };

const App = () => {
  const context = useProductContext();
  const Screen = SCREENS[context?.extension?.type];
  return Screen ? <Screen /> : <Spinner label="Loading Cold Tab" />;
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
