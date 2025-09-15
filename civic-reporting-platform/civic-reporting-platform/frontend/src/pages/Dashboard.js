import React from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  Alert,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import {
  Chat as ChatIcon,
  Translate as TranslateIcon,
  Mic as MicIcon,
  VolumeUp as VolumeUpIcon,
  Speed as SpeedIcon,
  SmartToy as BotIcon,
} from '@mui/icons-material';

const Dashboard = () => {
  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Civic Reporting Platform Dashboard
      </Typography>
      
      <Alert severity="success" sx={{ mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          🎉 Multilingual Chatbot Now Available!
        </Typography>
        <Typography variant="body2">
          Click the chat icon in the bottom-right corner to start using our AI-powered assistant 
          that supports 12+ Indian languages including Hindi, Tamil, Telugu, Bengali, and more!
        </Typography>
      </Alert>

      <Grid container spacing={3}>
        {/* Chatbot Features Card */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" mb={2}>
                <BotIcon color="primary" sx={{ mr: 1, fontSize: 32 }} />
                <Typography variant="h5">
                  नागरिक सहायक | Civic Assistant
                </Typography>
              </Box>
              
              <Typography variant="body1" paragraph>
                Our intelligent chatbot can help citizens and administrators in multiple languages:
              </Typography>

              <List>
                <ListItem>
                  <ListItemIcon>
                    <ChatIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Report Issues Conversationally"
                    secondary="Submit potholes, streetlight, garbage, and other civic reports through natural conversation"
                  />
                </ListItem>

                <ListItem>
                  <ListItemIcon>
                    <TranslateIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="12+ Indian Languages Supported"
                    secondary="Hindi, English, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese"
                  />
                </ListItem>

                <ListItem>
                  <ListItemIcon>
                    <MicIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Voice Input & Output"
                    secondary="Speak in your preferred language and get audio responses"
                  />
                </ListItem>

                <ListItem>
                  <ListItemIcon>
                    <SpeedIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary="Real-time Status Updates"
                    secondary="Check report status, get emergency contacts, and receive notifications"
                  />
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* Quick Stats */}
        <Grid item xs={12} md={4}>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <ChatIcon sx={{ fontSize: 48, color: 'primary.main', mb: 1 }} />
                <Typography variant="h6">Interactive Chat</Typography>
                <Typography variant="body2" color="text.secondary">
                  Conversational report submission
                </Typography>
              </Paper>
            </Grid>

            <Grid item xs={12}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <TranslateIcon sx={{ fontSize: 48, color: 'secondary.main', mb: 1 }} />
                <Typography variant="h6">12+ Languages</Typography>
                <Typography variant="body2" color="text.secondary">
                  Automatic language detection
                </Typography>
              </Paper>
            </Grid>

            <Grid item xs={12}>
              <Paper sx={{ p: 2, textAlign: 'center' }}>
                <VolumeUpIcon sx={{ fontSize: 48, color: 'success.main', mb: 1 }} />
                <Typography variant="h6">Voice Enabled</Typography>
                <Typography variant="body2" color="text.secondary">
                  Speech-to-text & text-to-speech
                </Typography>
              </Paper>
            </Grid>
          </Grid>
        </Grid>

        {/* Usage Instructions */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                How to Use the Chatbot
              </Typography>
              
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" gutterBottom color="primary">
                    For Citizens:
                  </Typography>
                  <List dense>
                    <ListItem>
                      <Typography variant="body2">
                        • Click the chat button to start a conversation
                      </Typography>
                    </ListItem>
                    <ListItem>
                      <Typography variant="body2">
                        • Say "Report a problem" or "शिकायत दर्ज करें"
                      </Typography>
                    </ListItem>
                    <ListItem>
                      <Typography variant="body2">
                        • Follow the guided conversation to submit your report
                      </Typography>
                    </ListItem>
                    <ListItem>
                      <Typography variant="body2">
                        • Use "Check status" to track your reports
                      </Typography>
                    </ListItem>
                  </List>
                </Grid>

                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" gutterBottom color="primary">
                    Supported Conversations:
                  </Typography>
                  <List dense>
                    <ListItem>
                      <Typography variant="body2">
                        • नमस्ते, मुझे एक गड्ढे की शिकायत करनी है (Hindi)
                      </Typography>
                    </ListItem>
                    <ListItem>
                      <Typography variant="body2">
                        • வணக்கம், குழி பிரச்சனை புகார் செய்ய வேண்டும் (Tamil)
                      </Typography>
                    </ListItem>
                    <ListItem>
                      <Typography variant="body2">
                        • Report a streetlight issue (English)
                      </Typography>
                    </ListItem>
                    <ListItem>
                      <Typography variant="body2">
                        • Emergency contacts please
                      </Typography>
                    </ListItem>
                  </List>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Dashboard;