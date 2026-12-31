import React from 'react';
import { Text, TextProps } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface ThemedTextProps extends TextProps {
  variant?: 'heading' | 'subheading' | 'body' | 'caption';
}

export const ThemedText: React.FC<ThemedTextProps> = ({
  variant = 'body',
  style,
  ...props
}) => {
  const { colors, typography } = useTheme();
  const { headingFont, bodyFont, scale } = typography;

  const variantStyles = {
    heading: {
      fontFamily: headingFont,
      fontSize: 26 * scale,
      fontWeight: '700' as const,
      color: colors.text,
    },
    subheading: {
      fontFamily: headingFont,
      fontSize: 18 * scale,
      fontWeight: '600' as const,
      color: colors.text,
    },
    body: {
      fontFamily: bodyFont,
      fontSize: 15 * scale,
      color: colors.text,
    },
    caption: {
      fontFamily: bodyFont,
      fontSize: 13 * scale,
      color: colors.textSecondary,
    },
  };

  return <Text style={[variantStyles[variant], style]} {...props} />;
};